import { DEFAULT_WIDGETS } from './defaults';
import { today } from './dates';
import type { Activity, Area, Goal, JournalEntry, Settings } from './types';

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export const now = () => new Date().toISOString();

const lifecycle = () => ({ createdAt: now(), updatedAt: now(), archived: false, deletedAt: null });

export function newArea(partial: Partial<Area> & Pick<Area, 'name'>): Area {
  return {
    id: uid(),
    color: '#6b7280',
    icon: 'circle',
    order: 0,
    weeklyTargetMinutes: null,
    metrics: [],
    ...lifecycle(),
    ...partial,
  };
}

export function newGoal(partial: Partial<Goal> & Pick<Goal, 'areaId' | 'title'>): Goal {
  return {
    id: uid(),
    description: '',
    type: 'quantitative',
    status: 'active',
    priority: 'medium',
    startDate: today(),
    dueDate: null,
    targetValue: null,
    currentValue: 0,
    unit: '',
    milestones: [],
    valueLog: [],
    completedAt: null,
    ...lifecycle(),
    ...partial,
  };
}

export function newActivity(partial: Partial<Activity> & Pick<Activity, 'areaId'>): Activity {
  return {
    id: uid(),
    date: today(),
    goalId: null,
    durationMinutes: 0,
    note: '',
    quantity: null,
    metricId: null,
    ...lifecycle(),
    ...partial,
  };
}

export function newJournalEntry(partial: Partial<JournalEntry> = {}): JournalEntry {
  return {
    id: uid(),
    date: today(),
    kind: 'daily',
    title: '',
    text: '',
    mood: null,
    goalIds: [],
    ...lifecycle(),
    ...partial,
  };
}

export function defaultSettings(): Settings {
  return {
    id: 'settings',
    theme: 'system',
    widgets: DEFAULT_WIDGETS.map((w) => ({ ...w })),
    onboarded: false,
    timer: null,
    sync: { enabled: false, provider: null },
  };
}
