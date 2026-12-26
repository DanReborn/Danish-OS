import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Activity, Area, DailyPriority, Goal, JournalEntry, Settings, Tombstone, WeekPlan } from '../domain/types';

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
  tombstones: { key: string; value: Tombstone };
}

export type DataStore = 'areas' | 'goals' | 'activities' | 'journal' | 'dailyPriorities' | 'weekPlans';
export type StoreName = DataStore | 'settings';
/** Stores mit synchronisierten Nutzdaten */
export const DATA_STORES: DataStore[] = ['areas', 'goals', 'activities', 'journal', 'dailyPriorities', 'weekPlans'];
export const STORES: StoreName[] = [...DATA_STORES, 'settings'];

export const DB_VERSION = 2;

export function openDanishDB(name = 'danish-os'): Promise<IDBPDatabase<DanishDB>> {
  return openDB<DanishDB>(name, DB_VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) createV1(db);
      // v2: Tombstones für geräteübergreifende Synchronisation von Löschungen
      if (oldVersion < 2) db.createObjectStore('tombstones', { keyPath: 'id' });
    },
  });
}

function createV1(db: IDBPDatabase<DanishDB>) {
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
}
