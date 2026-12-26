import type { IDBPDatabase } from 'idb';
import { defaultSettings, now } from '../domain/factories';
import type { Activity, Area, DailyPriority, DataSnapshot, Goal, JournalEntry, Settings, WeekPlan } from '../domain/types';
import { STORES, openDanishDB, type DanishDB } from './db';

type Entity = Area | Goal | Activity | JournalEntry;
type LifecycleStore = 'areas' | 'goals' | 'activities' | 'journal';

/**
 * Repository: einzige Schnittstelle zwischen Geschäftslogik/UI und IndexedDB.
 * Ein späterer Sync-Adapter kann auf loadAll()/replaceAll() aufsetzen.
 */
export class Repository {
  private constructor(private db: IDBPDatabase<DanishDB>) {}

  static async open(name?: string) {
    return new Repository(await openDanishDB(name));
  }

  close() {
    this.db.close();
  }

  async loadAll(): Promise<DataSnapshot> {
    const [areas, goals, activities, journal, dailyPriorities, weekPlans, settings] = await Promise.all([
      this.db.getAll('areas'),
      this.db.getAll('goals'),
      this.db.getAll('activities'),
      this.db.getAll('journal'),
      this.db.getAll('dailyPriorities'),
      this.db.getAll('weekPlans'),
      this.db.get('settings', 'settings'),
    ]);
    return {
      areas: areas.sort((a, b) => a.order - b.order),
      goals,
      activities,
      journal,
      dailyPriorities,
      weekPlans,
      settings: settings ?? defaultSettings(),
    };
  }

  // ---------- generische Schreiboperationen ----------

  async putArea(a: Area) {
    await this.db.put('areas', { ...a, updatedAt: now() });
  }
  async putGoal(g: Goal) {
    await this.db.put('goals', { ...g, updatedAt: now() });
  }
  async putActivity(a: Activity) {
    await this.db.put('activities', { ...a, updatedAt: now() });
  }
  async putJournal(j: JournalEntry) {
    await this.db.put('journal', { ...j, updatedAt: now() });
  }
  async putDailyPriority(p: DailyPriority) {
    await this.db.put('dailyPriorities', p);
  }
  async deleteDailyPriority(id: string) {
    await this.db.delete('dailyPriorities', id);
  }
  async putWeekPlan(p: WeekPlan) {
    await this.db.put('weekPlans', { ...p, updatedAt: now() });
  }
  async putSettings(s: Settings) {
    await this.db.put('settings', s);
  }

  /** Reihenfolge der Bereiche in einer Transaktion speichern. */
  async reorderAreas(orderedIds: string[]) {
    const tx = this.db.transaction('areas', 'readwrite');
    await Promise.all(
      orderedIds.map(async (id, i) => {
        const a = await tx.store.get(id);
        if (a) await tx.store.put({ ...a, order: i, updatedAt: now() });
      }),
    );
    await tx.done;
  }

  // ---------- Lebenszyklus: archivieren, löschen (Papierkorb), wiederherstellen, endgültig löschen ----------

  private async patch(store: LifecycleStore, id: string, patch: Partial<Entity>) {
    const tx = this.db.transaction(store, 'readwrite');
    const item = await tx.store.get(id);
    if (!item) throw new Error(`Eintrag ${id} nicht gefunden`);
    await tx.store.put({ ...item, ...patch, updatedAt: now() } as never);
    await tx.done;
  }

  archive(store: LifecycleStore, id: string) {
    return this.patch(store, id, { archived: true });
  }
  unarchive(store: LifecycleStore, id: string) {
    return this.patch(store, id, { archived: false });
  }
  /** In den Papierkorb verschieben (wiederherstellbar). */
  softDelete(store: LifecycleStore, id: string) {
    return this.patch(store, id, { deletedAt: now() });
  }
  restore(store: LifecycleStore, id: string) {
    return this.patch(store, id, { deletedAt: null });
  }

  /**
   * Endgültig löschen. Abhängige Daten werden konsistent mitbereinigt:
   * - Bereich: zugehörige Ziele und Aktivitäten werden gelöscht.
   * - Ziel: Aktivitäten bleiben (Zeit bleibt im Bereich erhalten), verlieren aber die Zielzuordnung.
   * - Verknüpfungen in Reflexionen und Prioritäten werden entfernt.
   */
  async purge(store: LifecycleStore, id: string) {
    const tx = this.db.transaction(['areas', 'goals', 'activities', 'journal', 'dailyPriorities', 'weekPlans'], 'readwrite');
    const goalsStore = tx.objectStore('goals');
    const actStore = tx.objectStore('activities');

    const removeGoalRefs = async (goalIds: Set<string>) => {
      if (goalIds.size === 0) return;
      for (const j of await tx.objectStore('journal').getAll()) {
        if (j.goalIds.some((g) => goalIds.has(g)))
          await tx.objectStore('journal').put({ ...j, goalIds: j.goalIds.filter((g) => !goalIds.has(g)) });
      }
      for (const p of await tx.objectStore('dailyPriorities').getAll()) {
        if (p.goalId && goalIds.has(p.goalId)) await tx.objectStore('dailyPriorities').put({ ...p, goalId: null });
      }
      for (const w of await tx.objectStore('weekPlans').getAll()) {
        if (w.priorities.some((p) => p.goalId && goalIds.has(p.goalId)))
          await tx.objectStore('weekPlans').put({
            ...w,
            priorities: w.priorities.map((p) => (p.goalId && goalIds.has(p.goalId) ? { ...p, goalId: null } : p)),
          });
      }
    };

    if (store === 'areas') {
      const goals = await goalsStore.index('byArea').getAll(id);
      for (const g of goals) await goalsStore.delete(g.id);
      for (const a of await actStore.index('byArea').getAll(id)) await actStore.delete(a.id);
      await removeGoalRefs(new Set(goals.map((g) => g.id)));
      await tx.objectStore('areas').delete(id);
    } else if (store === 'goals') {
      for (const a of await actStore.getAll()) {
        if (a.goalId === id) await actStore.put({ ...a, goalId: null });
      }
      await removeGoalRefs(new Set([id]));
      await goalsStore.delete(id);
    } else {
      await tx.objectStore(store).delete(id);
    }
    await tx.done;
  }

  /** Kompletten Datenbestand atomar ersetzen (Backup-Import). */
  async replaceAll(data: DataSnapshot) {
    const tx = this.db.transaction(STORES, 'readwrite');
    await Promise.all(STORES.map((s) => tx.objectStore(s).clear()));
    for (const a of data.areas) await tx.objectStore('areas').put(a);
    for (const g of data.goals) await tx.objectStore('goals').put(g);
    for (const a of data.activities) await tx.objectStore('activities').put(a);
    for (const j of data.journal) await tx.objectStore('journal').put(j);
    for (const p of data.dailyPriorities) await tx.objectStore('dailyPriorities').put(p);
    for (const w of data.weekPlans) await tx.objectStore('weekPlans').put(w);
    await tx.objectStore('settings').put(data.settings);
    await tx.done;
  }
}
