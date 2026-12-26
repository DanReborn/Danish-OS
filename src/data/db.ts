import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Activity, Area, DailyPriority, Goal, JournalEntry, Settings, WeekPlan } from '../domain/types';

/**
 * IndexedDB-Schema. Jede Entität liegt in einem eigenen Object Store.
 * Daten verlassen das Gerät nie automatisch.
 */
export interface DanishDB extends DBSchema {
  areas: { key: string; value: Area };
  goals: { key: string; value: Goal; indexes: { byArea: string } };
  activities: { key: string; value: Activity; indexes: { byDate: string; byArea: string } };
  journal: { key: string; value: JournalEntry; indexes: { byDate: string } };
  dailyPriorities: { key: string; value: DailyPriority; indexes: { byDate: string } };
  weekPlans: { key: string; value: WeekPlan };
  settings: { key: string; value: Settings };
}

export type StoreName = 'areas' | 'goals' | 'activities' | 'journal' | 'dailyPriorities' | 'weekPlans' | 'settings';
export const STORES: StoreName[] = ['areas', 'goals', 'activities', 'journal', 'dailyPriorities', 'weekPlans', 'settings'];

export const DB_VERSION = 1;

export function openDanishDB(name = 'danish-os'): Promise<IDBPDatabase<DanishDB>> {
  return openDB<DanishDB>(name, DB_VERSION, {
    upgrade(db) {
      db.createObjectStore('areas', { keyPath: 'id' });
      const goals = db.createObjectStore('goals', { keyPath: 'id' });
      goals.createIndex('byArea', 'areaId');
      const acts = db.createObjectStore('activities', { keyPath: 'id' });
      acts.createIndex('byDate', 'date');
      acts.createIndex('byArea', 'areaId');
      const journal = db.createObjectStore('journal', { keyPath: 'id' });
      journal.createIndex('byDate', 'date');
      const prio = db.createObjectStore('dailyPriorities', { keyPath: 'id' });
      prio.createIndex('byDate', 'date');
      db.createObjectStore('weekPlans', { keyPath: 'id' });
      db.createObjectStore('settings', { keyPath: 'id' });
    },
  });
}
