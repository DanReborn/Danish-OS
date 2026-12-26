import { endOfWeek } from './dates';
import { activitiesForGoal, isActivityDriven } from './progress';
import { byPriority, currentGoals } from './selectors';
import { weekComparison } from './stats';
import type { DataSnapshot, Goal, ISODate, JournalEntry, WeekPlan } from './types';

/** Freitextsuche über Titel, Text und verknüpfte Ziele (alle Suchbegriffe müssen vorkommen). */
export function searchJournal(entries: JournalEntry[], query: string, goalTitle: (id: string) => string): JournalEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries;
  const terms = q.split(/\s+/);
  return entries.filter((e) => {
    const hay = [e.title, e.text, ...e.goalIds.map(goalTitle)].join(' ').toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}

export function emptyWeekPlan(weekStart: ISODate): WeekPlan {
  return { id: weekStart, priorities: [], reflection: '', updatedAt: new Date().toISOString() };
}

export interface WeeklyReview {
  weekStart: ISODate;
  weekEnd: ISODate;
  milestones: { goal: Goal; title: string; date: ISODate }[];
  comparison: ReturnType<typeof weekComparison>;
  topGoals: { goal: Goal; weekMinutes: number; weekQuantity: number }[];
  plan: WeekPlan;
  openPriorities: WeekPlan['priorities'];
}

/** Automatische Wochenübersicht – ausschließlich aus erfassten Daten. */
export function buildWeeklyReview(data: DataSnapshot, weekStart: ISODate): WeeklyReview {
  const weekEnd = endOfWeek(weekStart);
  const inWeek = (iso?: string | null) => !!iso && iso.slice(0, 10) >= weekStart && iso.slice(0, 10) <= weekEnd;
  const goals = data.goals.filter((g) => !g.deletedAt);

  const milestones: WeeklyReview['milestones'] = [];
  for (const g of goals) {
    for (const m of g.milestones) if (inWeek(m.doneAt)) milestones.push({ goal: g, title: m.title, date: m.doneAt!.slice(0, 10) });
    if (g.type === 'binary' && inWeek(g.completedAt)) milestones.push({ goal: g, title: g.title, date: g.completedAt!.slice(0, 10) });
  }
  milestones.sort((a, b) => a.date.localeCompare(b.date));

  const areas = data.areas.filter((a) => !a.deletedAt);
  const topGoals = currentGoals(data)
    .sort(byPriority)
    .slice(0, 6)
    .map((goal) => {
      const acts = activitiesForGoal(goal, data.activities).filter((a) => a.date >= weekStart && a.date <= weekEnd);
      return {
        goal,
        weekMinutes: acts.reduce((s, a) => s + a.durationMinutes, 0),
        weekQuantity: isActivityDriven(goal) ? acts.reduce((s, a) => s + (a.quantity ?? 0), 0) : 0,
      };
    });

  const plan = data.weekPlans.find((p) => p.id === weekStart) ?? emptyWeekPlan(weekStart);
  return {
    weekStart,
    weekEnd,
    milestones,
    comparison: weekComparison(data.activities, areas, weekStart),
    topGoals,
    plan,
    openPriorities: plan.priorities.filter((p) => !p.done),
  };
}
