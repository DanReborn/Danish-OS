import { addDays, daysBetween, endOfWeek, startOfWeek, today } from './dates';
import type { Activity, Goal, ISODate } from './types';

/**
 * Fortschritt eines Ziels – abhängig vom Zieltyp.
 * 'none' bedeutet: kein messbarer Zielwert → es wird KEINE Prozentzahl angezeigt.
 */
export type Progress =
  | {
      kind: 'ratio';
      ratio: number; // 0..1 (gekappt)
      percent: number; // ungekappt, gerundet
      current: number;
      target: number;
      unit: string;
    }
  | { kind: 'binary'; done: boolean }
  | { kind: 'none'; current: number | null; unit: string };

const alive = (a: Activity) => !a.deletedAt;

export function activitiesForGoal(goal: Goal, activities: Activity[]): Activity[] {
  return activities.filter((a) => alive(a) && a.goalId === goal.id);
}

/** Zählen Aktivitäten automatisch auf den Zielwert? */
export function isActivityDriven(goal: Goal): boolean {
  return goal.type === 'quantitative' || goal.type === 'time' || goal.type === 'habit';
}

/** Distinkte Tage mit Aktivität für ein Gewohnheitsziel in der Woche von refDate. */
export function habitDaysInWeek(goal: Goal, activities: Activity[], refDate: ISODate): number {
  const from = startOfWeek(refDate);
  const to = endOfWeek(refDate);
  const days = new Set(
    activitiesForGoal(goal, activities)
      .filter((a) => a.date >= from && a.date <= to)
      .map((a) => a.date),
  );
  return days.size;
}

export function goalCurrentValue(goal: Goal, activities: Activity[], refDate: ISODate = today()): number {
  const linked = activitiesForGoal(goal, activities);
  switch (goal.type) {
    case 'quantitative':
      return goal.currentValue + linked.reduce((s, a) => s + (a.quantity ?? 0), 0);
    case 'time':
      return goal.currentValue + linked.reduce((s, a) => s + a.durationMinutes, 0) / 60;
    case 'habit':
      return habitDaysInWeek(goal, activities, refDate);
    case 'milestones':
      return goal.milestones.filter((m) => m.doneAt).length;
    case 'binary':
      return goal.completedAt ? 1 : 0;
    default:
      return goal.currentValue;
  }
}

export function goalUnit(goal: Goal): string {
  switch (goal.type) {
    case 'time':
      return 'h';
    case 'percentage':
      return '%';
    case 'habit':
      return 'Tage/Woche';
    case 'milestones':
      return 'Meilensteine';
    default:
      return goal.unit;
  }
}

export function goalTarget(goal: Goal): number | null {
  switch (goal.type) {
    case 'percentage':
      return 100;
    case 'milestones':
      return goal.milestones.length || null;
    case 'binary':
      return 1;
    case 'open':
      return null;
    default:
      return goal.targetValue && goal.targetValue > 0 ? goal.targetValue : null;
  }
}

export function goalProgress(goal: Goal, activities: Activity[], refDate: ISODate = today()): Progress {
  if (goal.type === 'binary') return { kind: 'binary', done: !!goal.completedAt };
  const current = goalCurrentValue(goal, activities, refDate);
  const target = goalTarget(goal);
  const unit = goalUnit(goal);
  if (target === null) {
    return { kind: 'none', current: goal.type === 'open' && !goal.unit ? null : current, unit };
  }
  const raw = current / target;
  return {
    kind: 'ratio',
    ratio: Math.max(0, Math.min(1, raw)),
    percent: Math.round(raw * 100),
    current,
    target,
    unit,
  };
}

export interface HistoryPoint {
  date: ISODate;
  value: number;
}

/**
 * Historische Zielentwicklung, ausschließlich aus erfassten Daten:
 * manuelle Wertänderungen (valueLog), verknüpfte Aktivitäten und erledigte Meilensteine.
 */
export function goalHistory(goal: Goal, activities: Activity[], refDate: ISODate = today()): HistoryPoint[] {
  const linked = activitiesForGoal(goal, activities);

  if (goal.type === 'habit') {
    const points: HistoryPoint[] = [];
    for (let i = 11; i >= 0; i--) {
      const wk = startOfWeek(addDays(refDate, -7 * i));
      const earliest = [goal.startDate, ...linked.map((a) => a.date)].sort()[0];
      if (wk < startOfWeek(earliest)) continue;
      points.push({ date: wk, value: habitDaysInWeek(goal, activities, wk) });
    }
    return points;
  }

  if (goal.type === 'milestones') {
    const done = goal.milestones
      .filter((m) => m.doneAt)
      .map((m) => m.doneAt!.slice(0, 10))
      .sort();
    if (done.length === 0) return [];
    const points: HistoryPoint[] = [{ date: goal.startDate < done[0] ? goal.startDate : done[0], value: 0 }];
    done.forEach((d, i) => points.push({ date: d, value: i + 1 }));
    return mergeSameDay(points);
  }

  if (goal.type === 'binary') {
    if (!goal.completedAt) return [];
    return mergeSameDay([
      { date: goal.startDate, value: 0 },
      { date: goal.completedAt.slice(0, 10), value: 1 },
    ]);
  }

  const contributes = goal.type === 'quantitative' || goal.type === 'time';
  const dates = new Set<ISODate>(goal.valueLog.map((v) => v.date));
  if (contributes) linked.forEach((a) => dates.add(a.date));
  if (dates.size === 0) return [];
  const sorted = [...dates].sort();
  const log = [...goal.valueLog].sort((a, b) => a.date.localeCompare(b.date));

  return sorted.map((date) => {
    const manual = log.filter((v) => v.date <= date).at(-1)?.value ?? 0;
    let fromActivities = 0;
    if (contributes) {
      const until = linked.filter((a) => a.date <= date);
      fromActivities =
        goal.type === 'time'
          ? until.reduce((s, a) => s + a.durationMinutes, 0) / 60
          : until.reduce((s, a) => s + (a.quantity ?? 0), 0);
    }
    return { date, value: Math.round((manual + fromActivities) * 100) / 100 };
  });
}

function mergeSameDay(points: HistoryPoint[]): HistoryPoint[] {
  const map = new Map<ISODate, number>();
  points.forEach((p) => map.set(p.date, p.value));
  return [...map.entries()].map(([date, value]) => ({ date, value }));
}

export interface Deadline {
  date: ISODate;
  title: string;
  goalId: string;
  goalTitle: string;
  areaId: string;
  kind: 'goal' | 'milestone';
  daysLeft: number;
}

/** Offene Fristen (Ziele) und Meilensteine – inkl. überfälliger – bis horizon Tage in die Zukunft. */
export function upcomingDeadlines(goals: Goal[], refDate: ISODate = today(), horizon = 30): Deadline[] {
  const limit = addDays(refDate, horizon);
  const out: Deadline[] = [];
  for (const g of goals) {
    if (g.archived || g.deletedAt || g.status === 'done' || g.status === 'cancelled') continue;
    if (g.dueDate && g.dueDate <= limit && !g.completedAt) {
      out.push({
        date: g.dueDate,
        title: g.title,
        goalId: g.id,
        goalTitle: g.title,
        areaId: g.areaId,
        kind: 'goal',
        daysLeft: daysBetween(refDate, g.dueDate),
      });
    }
    for (const m of g.milestones) {
      if (m.dueDate && !m.doneAt && m.dueDate <= limit) {
        out.push({
          date: m.dueDate,
          title: m.title,
          goalId: g.id,
          goalTitle: g.title,
          areaId: g.areaId,
          kind: 'milestone',
          daysLeft: daysBetween(refDate, m.dueDate),
        });
      }
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
