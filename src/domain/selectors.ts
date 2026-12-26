import type { Area, DataSnapshot, Goal } from './types';
import { today } from './dates';

/** Bereiche, die im Alltag sichtbar sind. */
export const activeAreas = (areas: Area[]) => areas.filter((a) => !a.archived && !a.deletedAt);

/** Ziele, deren Bereich und sie selbst nicht gelöscht sind. */
export function liveGoals(data: Pick<DataSnapshot, 'areas' | 'goals'>): Goal[] {
  const ok = new Set(data.areas.filter((a) => !a.deletedAt).map((a) => a.id));
  return data.goals.filter((g) => !g.deletedAt && ok.has(g.areaId));
}

/** Aktive (laufende) Ziele aktiver Bereiche. */
export function currentGoals(data: Pick<DataSnapshot, 'areas' | 'goals'>): Goal[] {
  const ok = new Set(activeAreas(data.areas).map((a) => a.id));
  return liveGoals(data).filter((g) => !g.archived && ok.has(g.areaId) && (g.status === 'active' || g.status === 'planned'));
}

const PRIO_RANK = { high: 0, medium: 1, low: 2 } as const;
export const byPriority = (a: Goal, b: Goal) =>
  PRIO_RANK[a.priority] - PRIO_RANK[b.priority] || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999');

/**
 * Hält das Werteprotokoll aktuell, wenn sich der manuell gepflegte Wert ändert.
 * Pro Tag wird nur der letzte Wert gespeichert.
 */
export function withValueLog(prev: Goal | undefined, next: Goal, date = today()): Goal {
  if (prev && prev.currentValue === next.currentValue && prev.type === next.type) return next;
  if (!prev && next.currentValue === 0) return next;
  const log = next.valueLog.filter((v) => v.date !== date);
  log.push({ date, value: next.currentValue });
  return { ...next, valueLog: log.sort((a, b) => a.date.localeCompare(b.date)) };
}
