import { DEFAULT_WIDGETS } from './defaults';
import { defaultSettings } from './factories';
import type { BackupFile, DataSnapshot, GoalType, WidgetType } from './types';

export const SCHEMA_VERSION = 1;

const GOAL_TYPES: GoalType[] = ['quantitative', 'time', 'percentage', 'binary', 'habit', 'milestones', 'open'];
const GOAL_STATUS = ['planned', 'active', 'paused', 'done', 'cancelled'];
const PRIORITIES = ['high', 'medium', 'low'];
const JOURNAL_KINDS = ['daily', 'weekly', 'note'];
const WIDGET_TYPES = DEFAULT_WIDGETS.map((w) => w.type);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isDate = (v: unknown) => isStr(v) && DATE_RE.test(v);
const optDate = (v: unknown) => v == null || isDate(v);
const optNum = (v: unknown) => v == null || isNum(v);

export type ValidationResult = { ok: true; data: DataSnapshot } | { ok: false; errors: string[] };

/**
 * Validiert eine importierte Backup-Datei vollständig, bevor irgendetwas überschrieben wird.
 * Prüft Struktur, Pflichtfelder, Wertebereiche, eindeutige IDs und Referenzen.
 */
export function validateBackup(input: unknown): ValidationResult {
  const errors: string[] = [];
  const err = (m: string) => {
    if (errors.length < 50) errors.push(m);
  };

  if (!isObj(input)) return { ok: false, errors: ['Datei enthält kein gültiges JSON-Objekt.'] };
  if (input.app !== 'danish-os') err('Datei ist kein Danish-OS-Backup (Feld "app" fehlt oder ist falsch).');
  if (!isNum(input.schemaVersion) || input.schemaVersion > SCHEMA_VERSION)
    err(`Nicht unterstützte Schema-Version: ${String(input.schemaVersion)}.`);
  const d = input.data;
  if (!isObj(d)) return { ok: false, errors: [...errors, 'Feld "data" fehlt.'] };

  const lists = ['areas', 'goals', 'activities', 'journal', 'dailyPriorities', 'weekPlans'] as const;
  for (const k of lists) if (!Array.isArray(d[k])) err(`"${k}" muss eine Liste sein.`);
  if (errors.length) return { ok: false, errors };

  const ids = new Set<string>();
  const checkId = (o: Obj, where: string) => {
    if (!isStr(o.id) || !o.id) return err(`${where}: ID fehlt.`);
    if (ids.has(o.id)) err(`${where}: doppelte ID "${o.id}".`);
    ids.add(o.id);
  };
  const checkLifecycle = (o: Obj, where: string) => {
    if (!isStr(o.createdAt)) err(`${where}: createdAt fehlt.`);
    if (typeof o.archived !== 'boolean') err(`${where}: archived muss true/false sein.`);
  };

  const areaIds = new Set<string>();
  const metricIds = new Set<string>();
  (d.areas as unknown[]).forEach((a, i) => {
    const w = `Bereich #${i + 1}`;
    if (!isObj(a)) return err(`${w}: ungültiger Eintrag.`);
    checkId(a, w);
    checkLifecycle(a, w);
    if (!isStr(a.name) || !a.name.trim()) err(`${w}: Name fehlt.`);
    if (!isStr(a.color)) err(`${w}: Farbe fehlt.`);
    if (!isStr(a.icon)) err(`${w}: Icon fehlt.`);
    if (!isNum(a.order)) err(`${w}: Reihenfolge fehlt.`);
    if (!optNum(a.weeklyTargetMinutes)) err(`${w}: Wochenbudget ungültig.`);
    if (!Array.isArray(a.metrics)) err(`${w}: metrics muss eine Liste sein.`);
    else
      a.metrics.forEach((m: unknown, j: number) => {
        if (!isObj(m) || !isStr(m.id) || !isStr(m.name) || !isStr(m.unit)) return err(`${w}, Kennzahl #${j + 1}: ungültig.`);
        if (!['sum', 'avg', 'last'].includes(m.aggregation as string)) err(`${w}, Kennzahl "${m.name}": Aggregation ungültig.`);
        if (!['week', 'month'].includes(m.period as string)) err(`${w}, Kennzahl "${m.name}": Periode ungültig.`);
        metricIds.add(m.id);
      });
    if (isStr(a.id)) areaIds.add(a.id);
  });

  const goalIds = new Set<string>();
  (d.goals as unknown[]).forEach((g, i) => {
    const w = `Ziel #${i + 1}`;
    if (!isObj(g)) return err(`${w}: ungültiger Eintrag.`);
    checkId(g, w);
    checkLifecycle(g, w);
    if (!isStr(g.title) || !g.title.trim()) err(`${w}: Titel fehlt.`);
    if (!isStr(g.areaId) || !areaIds.has(g.areaId)) err(`${w}: verweist auf unbekannten Bereich.`);
    if (!GOAL_TYPES.includes(g.type as GoalType)) err(`${w}: Zieltyp ungültig.`);
    if (!GOAL_STATUS.includes(g.status as string)) err(`${w}: Status ungültig.`);
    if (!PRIORITIES.includes(g.priority as string)) err(`${w}: Priorität ungültig.`);
    if (!isDate(g.startDate)) err(`${w}: Startdatum ungültig.`);
    if (!optDate(g.dueDate)) err(`${w}: Zieldatum ungültig.`);
    if (!optNum(g.targetValue)) err(`${w}: Zielwert ungültig.`);
    if (!isNum(g.currentValue)) err(`${w}: aktueller Wert ungültig.`);
    if (!isStr(g.unit)) err(`${w}: Einheit fehlt.`);
    if (!Array.isArray(g.milestones)) err(`${w}: Meilensteine müssen eine Liste sein.`);
    else
      g.milestones.forEach((m: unknown, j: number) => {
        if (!isObj(m) || !isStr(m.id) || !isStr(m.title) || !optDate(m.dueDate))
          err(`${w}, Meilenstein #${j + 1}: ungültig.`);
      });
    if (!Array.isArray(g.valueLog)) err(`${w}: valueLog muss eine Liste sein.`);
    else if (g.valueLog.some((v: unknown) => !isObj(v) || !isDate(v.date) || !isNum(v.value)))
      err(`${w}: valueLog enthält ungültige Einträge.`);
    if (isStr(g.id)) goalIds.add(g.id);
  });

  (d.activities as unknown[]).forEach((a, i) => {
    const w = `Aktivität #${i + 1}`;
    if (!isObj(a)) return err(`${w}: ungültiger Eintrag.`);
    checkId(a, w);
    checkLifecycle(a, w);
    if (!isDate(a.date)) err(`${w}: Datum ungültig.`);
    if (!isStr(a.areaId) || !areaIds.has(a.areaId)) err(`${w}: verweist auf unbekannten Bereich.`);
    if (a.goalId != null && (!isStr(a.goalId) || !goalIds.has(a.goalId))) err(`${w}: verweist auf unbekanntes Ziel.`);
    if (a.metricId != null && (!isStr(a.metricId) || !metricIds.has(a.metricId)))
      err(`${w}: verweist auf unbekannte Kennzahl.`);
    if (!isNum(a.durationMinutes) || a.durationMinutes < 0) err(`${w}: Dauer ungültig.`);
    if (!optNum(a.quantity)) err(`${w}: Menge ungültig.`);
    if (!isStr(a.note)) err(`${w}: Notiz muss Text sein.`);
  });

  (d.journal as unknown[]).forEach((j, i) => {
    const w = `Reflexion #${i + 1}`;
    if (!isObj(j)) return err(`${w}: ungültiger Eintrag.`);
    checkId(j, w);
    checkLifecycle(j, w);
    if (!isDate(j.date)) err(`${w}: Datum ungültig.`);
    if (!JOURNAL_KINDS.includes(j.kind as string)) err(`${w}: Art ungültig.`);
    if (!isStr(j.text) || !isStr(j.title)) err(`${w}: Text fehlt.`);
    if (!Array.isArray(j.goalIds) || j.goalIds.some((g: unknown) => !isStr(g))) err(`${w}: Zielverknüpfungen ungültig.`);
  });

  (d.dailyPriorities as unknown[]).forEach((p, i) => {
    const w = `Tagespriorität #${i + 1}`;
    if (!isObj(p)) return err(`${w}: ungültiger Eintrag.`);
    checkId(p, w);
    if (!isDate(p.date) || !isStr(p.text) || typeof p.done !== 'boolean') err(`${w}: ungültig.`);
  });

  (d.weekPlans as unknown[]).forEach((p, i) => {
    const w = `Wochenplan #${i + 1}`;
    if (!isObj(p) || !isDate(p.id) || !Array.isArray(p.priorities) || !isStr(p.reflection)) err(`${w}: ungültig.`);
  });

  if (errors.length) return { ok: false, errors };

  // Einstellungen sind optional/tolerant: fehlende Felder werden mit Standardwerten ergänzt.
  const base = defaultSettings();
  const s = isObj(d.settings) ? d.settings : {};
  const widgets = Array.isArray(s.widgets)
    ? (s.widgets as unknown[]).filter(
        (w): w is { type: WidgetType; visible: boolean } =>
          isObj(w) && WIDGET_TYPES.includes(w.type as WidgetType) && typeof w.visible === 'boolean',
      )
    : base.widgets;
  for (const w of base.widgets) if (!widgets.some((x) => x.type === w.type)) widgets.push({ ...w, visible: false });

  const snapshot = d as unknown as DataSnapshot;
  return {
    ok: true,
    data: {
      ...snapshot,
      settings: {
        ...base,
        theme: ['light', 'dark', 'system'].includes(s.theme as string) ? (s.theme as DataSnapshot['settings']['theme']) : base.theme,
        widgets,
        onboarded: true,
        timer: null,
        // Synchronisation wird beim Import nie automatisch aktiviert.
        sync: { enabled: false, provider: null },
      },
    },
  };
}

export function buildBackup(data: DataSnapshot): BackupFile {
  return { app: 'danish-os', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data };
}
