import type { Activity, Area, DailyPriority, Goal, JournalEntry, SyncData, SyncDoc, Tombstone, WeekPlan } from './types';
import { validateBackup } from './validation';

/**
 * Zusammenführen zweier Datenstände (z. B. iPhone + Mac).
 * Regeln:
 *  - Einträge werden über ihre ID zugeordnet; bei Konflikten gewinnt die neueste Änderung (updatedAt).
 *  - Endgültig gelöschte Einträge (Tombstones) werden auf allen Geräten entfernt.
 *  - Verweise auf gelöschte Ziele/Bereiche werden bereinigt, damit der Bestand konsistent bleibt.
 * Reine Funktion – keine Ein-/Ausgabe.
 */

export const SYNC_SCHEMA_VERSION = 1;
export const EMPTY_SYNC_DATA: SyncData = { areas: [], goals: [], activities: [], journal: [], dailyPriorities: [], weekPlans: [] };

type WithId = { id: string; updatedAt?: string };

function mergeList<T extends WithId>(a: T[], b: T[], dead: Set<string>): T[] {
  const map = new Map<string, T>();
  for (const item of [...a, ...b]) {
    if (dead.has(item.id)) continue;
    const cur = map.get(item.id);
    if (!cur || (item.updatedAt ?? '') > (cur.updatedAt ?? '')) map.set(item.id, item);
  }
  return [...map.values()];
}

export function mergeTombstones(a: Tombstone[], b: Tombstone[]): Tombstone[] {
  const map = new Map<string, Tombstone>();
  for (const t of [...a, ...b]) if (!map.has(t.id) || t.at < map.get(t.id)!.at) map.set(t.id, t);
  return [...map.values()].sort((x, y) => x.id.localeCompare(y.id));
}

export function mergeSyncData(local: SyncData, remote: SyncData, tombstones: Tombstone[]): SyncData {
  const dead = new Set(tombstones.map((t) => t.id));
  const areas = mergeList<Area>(local.areas, remote.areas, dead);
  const areaIds = new Set(areas.map((a) => a.id));
  const goals = mergeList<Goal>(local.goals, remote.goals, dead).filter((g) => areaIds.has(g.areaId));
  const goalIds = new Set(goals.map((g) => g.id));
  const liveGoal = (id?: string | null) => (id && goalIds.has(id) ? id : null);
  const metricIds = new Set(areas.flatMap((a) => a.metrics.map((m) => m.id)));

  const activities = mergeList<Activity>(local.activities, remote.activities, dead)
    .filter((a) => areaIds.has(a.areaId))
    .map((a) => {
      const goalId = liveGoal(a.goalId);
      const metricId = a.metricId && metricIds.has(a.metricId) ? a.metricId : null;
      return goalId === (a.goalId ?? null) && metricId === (a.metricId ?? null) ? a : { ...a, goalId, metricId };
    });
  const journal = mergeList<JournalEntry>(local.journal, remote.journal, dead).map((j) =>
    j.goalIds.every((g) => goalIds.has(g)) ? j : { ...j, goalIds: j.goalIds.filter((g) => goalIds.has(g)) },
  );
  const dailyPriorities = mergeList<DailyPriority>(local.dailyPriorities, remote.dailyPriorities, dead).map((p) =>
    p.goalId && !goalIds.has(p.goalId) ? { ...p, goalId: null } : p,
  );
  const weekPlans = mergeList<WeekPlan>(local.weekPlans, remote.weekPlans, dead).map((w) =>
    w.priorities.some((p) => p.goalId && !goalIds.has(p.goalId))
      ? { ...w, priorities: w.priorities.map((p) => (p.goalId && !goalIds.has(p.goalId) ? { ...p, goalId: null } : p)) }
      : w,
  );

  const byId = <T extends { id: string }>(x: T[]) => x.sort((p, q) => p.id.localeCompare(q.id));
  return {
    areas: areas.sort((p, q) => p.order - q.order || p.id.localeCompare(q.id)),
    goals: byId(goals),
    activities: byId(activities),
    journal: byId(journal),
    dailyPriorities: byId(dailyPriorities),
    weekPlans: byId(weekPlans),
  };
}

/** Prüft eine heruntergeladene Sync-Datei mit derselben Validierung wie Backups. */
export function parseSyncDoc(input: unknown): { ok: true; doc: SyncDoc } | { ok: false; errors: string[] } {
  const d = input as Partial<SyncDoc> | null;
  if (!d || d.app !== 'danish-os-sync' || typeof d.schemaVersion !== 'number' || !d.data) {
    return { ok: false, errors: ['Die Sync-Datei stammt nicht von Danish OS.'] };
  }
  if (d.schemaVersion > SYNC_SCHEMA_VERSION) {
    return { ok: false, errors: ['Die Sync-Datei wurde mit einer neueren Version erstellt. Bitte die App aktualisieren (neu laden).'] };
  }
  const res = validateBackup({ app: 'danish-os', schemaVersion: 1, data: { ...d.data, settings: {} } });
  if (!res.ok) return res;
  const tombstones = Array.isArray(d.tombstones)
    ? d.tombstones.filter((t): t is Tombstone => !!t && typeof t.id === 'string' && typeof t.at === 'string')
    : [];
  const { settings: _settings, ...data } = res.data;
  return { ok: true, doc: { app: 'danish-os-sync', schemaVersion: d.schemaVersion, updatedAt: String(d.updatedAt ?? ''), data, tombstones } };
}

export function buildSyncDoc(data: SyncData, tombstones: Tombstone[]): SyncDoc {
  return { app: 'danish-os-sync', schemaVersion: SYNC_SCHEMA_VERSION, updatedAt: new Date().toISOString(), data, tombstones };
}

/** Inhaltlich gleich (ohne Zeitstempel der Datei)? Dann ist kein Upload nötig. */
export function sameSyncContent(a: SyncDoc, b: SyncDoc): boolean {
  return JSON.stringify([a.data, a.tombstones]) === JSON.stringify([b.data, b.tombstones]);
}
