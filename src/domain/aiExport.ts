import { addDays, endOfWeek, fmtDate, fmtHours, fmtLong, fmtMinutes, fmtNumber, isoWeek, startOfWeek, today } from './dates';
import { GOAL_STATUS_LABELS, GOAL_TYPE_LABELS, PRIORITY_LABELS } from './defaults';
import { activitiesForGoal, goalProgress, goalUnit } from './progress';
import { activitiesInRange, activeDays, metricValue, minutesByArea, totalMinutes } from './stats';
import type { DataSnapshot, Goal, ISODate } from './types';

/**
 * KI-Export: wandelt den Datenbestand in ein selbsterklärendes Markdown-Dokument um,
 * das sich als Quelle in NotebookLM, ChatGPT o. Ä. hochladen lässt.
 * Rein lokal – die Datei wird nur erzeugt, nie übertragen.
 */
export interface AiExportOptions {
  /** Beginn des Zeitraums (inklusive); null = alle Daten */
  from: ISODate | null;
  to: ISODate;
  includeJournal: boolean;
  includeActivityLog: boolean;
}

const md = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
const quote = (s: string) =>
  s
    .trim()
    .split(/\r?\n/)
    .map((l) => `> ${l}`)
    .join('\n');

export function buildAiExport(data: DataSnapshot, opts: AiExportOptions): string {
  const areas = data.areas.filter((a) => !a.deletedAt);
  const areaName = (id: string) => areas.find((a) => a.id === id)?.name ?? 'Unbekannter Bereich';
  const goals = data.goals.filter((g) => !g.deletedAt && areas.some((a) => a.id === g.areaId));
  const goalTitle = (id?: string | null) => goals.find((g) => g.id === id)?.title ?? '';
  const acts = data.activities.filter((a) => !a.deletedAt && areas.some((x) => x.id === a.areaId));

  const firstDate = [...acts.map((a) => a.date), ...data.journal.map((j) => j.date), ...goals.map((g) => g.startDate)].sort()[0];
  const from = opts.from ?? firstDate ?? opts.to;
  const to = opts.to;
  const inRange = activitiesInRange(acts, from, to);
  const journal = data.journal
    .filter((j) => !j.deletedAt && j.date >= from && j.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));

  const out: string[] = [];
  const h = (level: number, text: string) => out.push('', `${'#'.repeat(level)} ${text}`, '');
  const p = (...lines: string[]) => out.push(...lines);

  // ---------- Kopf & Lesehilfe ----------
  p(`# Danish OS – Persönlicher Datenexport`);
  p('');
  p(`- **Erstellt:** ${fmtLong(today())}`);
  p(`- **Zeitraum:** ${fmtDate(from)} bis ${fmtDate(to)}`);
  p(`- **Inhalt:** Lebensbereiche, Ziele, Zeiterfassung, Wochenübersichten${opts.includeJournal ? ', persönliche Reflexionen' : ''}`);
  h(2, 'Hinweise zur Interpretation');
  p(
    'Dieses Dokument stammt aus „Danish OS“, einem persönlichen Management-Cockpit einer einzelnen Person. ' +
      'Alle Zahlen basieren ausschließlich auf tatsächlich erfassten Daten.',
    '',
    '- **Lebensbereiche** gliedern das Leben (z. B. Studium, Gesundheit). Ein optionales *Wochenbudget* ist die geplante Zeit pro Woche (Soll).',
    '- **Ziele** gehören zu einem Lebensbereich. Zieltypen: quantitativ (Menge), zeitbasiert (Stunden), prozentual, Ja/Nein, Gewohnheit (Tage pro Woche), Meilensteine, ohne Zielwert.',
    '- **Fortschritt in %** gibt es nur bei messbaren Zielen. Ziele ohne Zielwert haben bewusst keine Prozentzahl.',
    '- **Aktivitäten** sind erfasste Zeiteinträge (Dauer in Minuten/Stunden), optional mit Menge, Ziel und Notiz.',
    '- **Wochen** sind ISO-Kalenderwochen (Montag bis Sonntag).',
    '- Zeit, Mengen und eigene Kennzahlen haben unterschiedliche Einheiten und dürfen nicht addiert werden.',
  );

  // ---------- Gesamtübersicht ----------
  h(2, 'Gesamtübersicht im Zeitraum');
  const total = totalMinutes(inRange);
  const days = activeDays(inRange, from, to).size;
  p(`- Erfasste Zeit gesamt: **${fmtHours(total)}** in ${inRange.length} Einträgen`);
  p(`- Tage mit Aktivität: **${days}**`);
  p(`- Laufende Ziele: ${goals.filter((g) => !g.archived && (g.status === 'active' || g.status === 'planned')).length}, erreichte Ziele: ${goals.filter((g) => g.status === 'done').length}`);
  const perArea = minutesByArea(inRange, areas, from, to);
  if (perArea.length) {
    p('', '| Lebensbereich | Zeit | Anteil |', '|---|---:|---:|');
    perArea.forEach((x) => p(`| ${md(x.name)} | ${fmtHours(x.minutes)} | ${Math.round((x.minutes / total) * 100)} % |`));
  }

  // ---------- Lebensbereiche & Ziele ----------
  h(2, 'Lebensbereiche und Ziele');
  for (const area of areas.sort((a, b) => a.order - b.order)) {
    h(3, `${area.name}${area.archived ? ' (archiviert)' : ''}`);
    const areaMin = totalMinutes(inRange.filter((a) => a.areaId === area.id));
    p(`- Erfasste Zeit im Zeitraum: ${fmtHours(areaMin)}`);
    if (area.weeklyTargetMinutes) p(`- Wochenbudget (Soll): ${fmtHours(area.weeklyTargetMinutes)} pro Woche`);
    for (const m of area.metrics) {
      const v = metricValue(m, acts, to);
      p(
        `- Eigene Kennzahl „${m.name}“ (${m.unit}, ${m.period === 'week' ? 'pro Woche' : 'pro Monat'}): aktuell ${v == null ? 'keine Daten' : `${fmtNumber(v, 2)} ${m.unit}`}${m.target != null ? `, Soll ${fmtNumber(m.target, 2)} ${m.unit}` : ''}`,
      );
    }
    const areaGoals = goals.filter((g) => g.areaId === area.id);
    if (!areaGoals.length) p('- Keine Ziele.');
    for (const g of areaGoals) out.push('', ...goalBlock(g, data, from, to));
  }

  // ---------- Wochenübersichten ----------
  h(2, 'Wochenübersichten');
  const weeks: ISODate[] = [];
  for (let w = startOfWeek(from); w <= to; w = addDays(w, 7)) weeks.push(w);
  for (const w of weeks.reverse()) {
    const we = endOfWeek(w);
    const wActs = activitiesInRange(acts, w, we);
    const plan = data.weekPlans.find((x) => x.id === w);
    const ms = goals.flatMap((g) => [
      ...g.milestones.filter((m) => m.doneAt && m.doneAt.slice(0, 10) >= w && m.doneAt.slice(0, 10) <= we).map((m) => `${m.title} (${g.title})`),
      ...(g.type === 'binary' && g.completedAt && g.completedAt.slice(0, 10) >= w && g.completedAt.slice(0, 10) <= we ? [g.title] : []),
    ]);
    if (!wActs.length && !plan && !ms.length) continue;
    h(3, `KW ${isoWeek(w)} (${fmtDate(w)} – ${fmtDate(we)})`);
    p(`- Zeit: ${fmtHours(totalMinutes(wActs))}, aktive Tage: ${new Set(wActs.map((a) => a.date)).size} von 7`);
    const wa = minutesByArea(wActs, areas, w, we);
    if (wa.length) p(`- Nach Bereich: ${wa.map((x) => `${x.name} ${fmtMinutes(x.minutes)}`).join(', ')}`);
    if (ms.length) p(`- Erreichte Meilensteine: ${ms.join('; ')}`);
    if (plan?.priorities.length) {
      p('- Wochenprioritäten:');
      plan.priorities.forEach((x) => p(`  - [${x.done ? 'x' : ' '}] ${x.text}${x.goalId && goalTitle(x.goalId) ? ` (Ziel: ${goalTitle(x.goalId)})` : ''}${x.done ? '' : ' – nicht erreicht'}`));
    }
    if (opts.includeJournal && plan?.reflection.trim()) p('- Wochenreflexion:', '', quote(plan.reflection), '');
  }

  // ---------- Tagesprioritäten ----------
  const prios = data.dailyPriorities.filter((x) => x.date >= from && x.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  if (prios.length) {
    h(2, 'Tagesprioritäten');
    const byDay = [...new Set(prios.map((x) => x.date))];
    byDay.forEach((d) => {
      const l = prios.filter((x) => x.date === d);
      p(`- ${fmtDate(d)}: ${l.map((x) => `${x.done ? '✓' : '✗'} ${x.text}`).join('; ')}`);
    });
  }

  // ---------- Reflexionen ----------
  if (opts.includeJournal) {
    h(2, 'Persönliche Reflexionen');
    if (!journal.length) p('Keine Einträge im Zeitraum.');
    const kind = { daily: 'Tagesreflexion', weekly: 'Wochenreflexion', note: 'Erkenntnis' } as const;
    for (const j of journal) {
      h(3, `${fmtLong(j.date)} – ${kind[j.kind]}${j.title ? `: ${j.title}` : ''}`);
      if (j.mood) p(`- Stimmung: ${j.mood} von 5`);
      const linked = j.goalIds.map(goalTitle).filter(Boolean);
      if (linked.length) p(`- Bezieht sich auf Ziele: ${linked.join(', ')}`);
      if (j.mood || linked.length) p('');
      p(j.text.trim());
    }
  }

  // ---------- Aktivitätsprotokoll ----------
  if (opts.includeActivityLog && inRange.length) {
    h(2, 'Aktivitätsprotokoll');
    p('| Datum | Lebensbereich | Ziel | Dauer | Menge | Notiz |', '|---|---|---|---:|---:|---|');
    [...inRange]
      .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
      .forEach((a) => {
        const area = areas.find((x) => x.id === a.areaId);
        const metric = area?.metrics.find((m) => m.id === a.metricId);
        const goal = goals.find((g) => g.id === a.goalId);
        const unit = metric ? `${metric.unit} (${metric.name})` : goal?.type === 'quantitative' ? goal.unit : '';
        p(
          `| ${a.date} | ${md(areaName(a.areaId))} | ${md(goal?.title ?? '')} | ${a.durationMinutes ? fmtMinutes(a.durationMinutes) : '–'} | ${a.quantity != null ? md(`${fmtNumber(a.quantity, 2)} ${unit}`) : ''} | ${md(a.note)} |`,
        );
      });
  }

  p('', '---', '*Ende des Exports.*', '');
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

function goalBlock(g: Goal, data: DataSnapshot, from: ISODate, to: ISODate): string[] {
  const acts = data.activities;
  const prog = goalProgress(g, acts, to);
  const linked = activitiesForGoal(g, acts).filter((a) => a.date >= from && a.date <= to);
  const lines = [`#### Ziel: ${g.title}`, ''];
  if (g.description.trim()) lines.push(g.description.trim(), '');
  lines.push(
    `- Typ: ${GOAL_TYPE_LABELS[g.type].label} · Status: ${GOAL_STATUS_LABELS[g.status]}${g.archived ? ' (archiviert)' : ''} · Priorität: ${PRIORITY_LABELS[g.priority]}`,
    `- Start: ${fmtDate(g.startDate)}${g.dueDate ? ` · Zieldatum: ${fmtDate(g.dueDate)}` : ''}`,
  );
  if (prog.kind === 'ratio') lines.push(`- Fortschritt: ${fmtNumber(prog.current, 2)} von ${fmtNumber(prog.target, 2)} ${prog.unit} (${prog.percent} %)`);
  else if (prog.kind === 'binary') lines.push(`- Fortschritt: ${prog.done ? `erledigt am ${fmtDate(g.completedAt!.slice(0, 10))}` : 'noch offen'}`);
  else lines.push(`- Fortschritt: kein messbarer Zielwert${prog.current ? ` (aktueller Wert ${fmtNumber(prog.current, 2)} ${goalUnit(g)})` : ''}`);
  if (linked.length) lines.push(`- Im Zeitraum investiert: ${fmtMinutes(linked.reduce((s, a) => s + a.durationMinutes, 0))} in ${linked.length} Aktivitäten`);
  if (g.milestones.length) {
    lines.push('- Meilensteine:');
    g.milestones.forEach((m) =>
      lines.push(
        `  - [${m.doneAt ? 'x' : ' '}] ${m.title}${m.dueDate ? ` (fällig ${fmtDate(m.dueDate)})` : ''}${m.doneAt ? ` – erreicht ${fmtDate(m.doneAt.slice(0, 10))}` : ''}`,
      ),
    );
  }
  return lines;
}
