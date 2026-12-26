import type { IDBPDatabase } from 'idb';
import { defaultSettings, now } from '../domain/factories';
import { EMPTY_SYNC_DATA, mergeSyncData, mergeTombstones } from '../domain/sync';
import type {
  Activity,
  Area,
  DailyPriority,
  DataSnapshot,
  Goal,
  JournalEntry,
  Settings,
  SyncData,
  Tombstone,
  WeekPlan,
} from '../domain/types';
import { DATA_STORES, STORES, openDanishDB, type DanishDB } from './db';

type Entity = Area | Goal | Activity | JournalEntry;
type LifecycleStore = 'areas' | 'goals' | 'activities' | 'journal';

/**
 * Repository: einzige Schnittstelle zwischen Geschäftslogik/UI und IndexedDB.
 * Endgültige Löschungen hinterlassen Tombstones, damit sie sich auf andere Geräte synchronisieren.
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

  getTombstones(): Promise<Tombstone[]> {
    return this.db.getAll('tombstones');
  }

  // ---------- Schreiboperationen ----------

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
    await this.db.put('dailyPriorities', { ...p, updatedAt: now() });
  }
  async deleteDailyPriority(id: string) {
    const tx = this.db.transaction(['dailyPriorities', 'tombstones'], 'readwrite');
    await tx.objectStore('dailyPriorities').delete(id);
    await tx.objectStore('tombstones').put({ id, at: now() });
    await tx.done;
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
   * Geänderte Einträge erhalten einen neuen Zeitstempel, gelöschte einen Tombstone.
   */
  async purge(store: LifecycleStore, id: string) {
    const tx = this.db.transaction([...DATA_STORES, 'tombstones' as const], 'readwrite');
    const ts = now();
    const goalsStore = tx.objectStore('goals');
    const actStore = tx.objectStore('activities');
    const dead: string[] = [id];

    const removeGoalRefs = async (goalIds: Set<string>) => {
      if (goalIds.size === 0) return;
      for (const a of await actStore.getAll()) {
        if (a.goalId && goalIds.has(a.goalId)) await actStore.put({ ...a, goalId: null, updatedAt: ts });
      }
      for (const j of await tx.objectStore('journal').getAll()) {
        if (j.goalIds.some((g) => goalIds.has(g)))
          await tx.objectStore('journal').put({ ...j, goalIds: j.goalIds.filter((g) => !goalIds.has(g)), updatedAt: ts });
      }
      for (const p of await tx.objectStore('dailyPriorities').getAll()) {
        if (p.goalId && goalIds.has(p.goalId)) await tx.objectStore('dailyPriorities').put({ ...p, goalId: null, updatedAt: ts });
      }
      for (const w of await tx.objectStore('weekPlans').getAll()) {
        if (w.priorities.some((p) => p.goalId && goalIds.has(p.goalId)))
          await tx.objectStore('weekPlans').put({
            ...w,
            updatedAt: ts,
            priorities: w.priorities.map((p) => (p.goalId && goalIds.has(p.goalId) ? { ...p, goalId: null } : p)),
          });
      }
    };

    if (store === 'areas') {
      const goals = await goalsStore.index('byArea').getAll(id);
      for (const g of goals) {
        await goalsStore.delete(g.id);
        dead.push(g.id);
      }
      for (const a of await actStore.index('byArea').getAll(id)) {
        await actStore.delete(a.id);
        dead.push(a.id);
      }
      await removeGoalRefs(new Set(goals.map((g) => g.id)));
      await tx.objectStore('areas').delete(id);
    } else if (store === 'goals') {
      await removeGoalRefs(new Set([id]));
      await goalsStore.delete(id);
    } else {
      await tx.objectStore(store).delete(id);
    }
    for (const d of dead) await tx.objectStore('tombstones').put({ id: d, at: ts });
    await tx.done;
  }

  /**
   * Kompletten Datenbestand atomar ersetzen (Backup-Import, Zurücksetzen).
   * Einträge, die danach nicht mehr existieren, erhalten Tombstones – so wirkt das Ersetzen
   * auch auf synchronisierten Geräten. markNewest: importierte Einträge gewinnen beim nächsten Sync.
   */
  async replaceAll(data: DataSnapshot, opts: { markNewest?: boolean } = {}) {
    const tx = this.db.transaction([...STORES, 'tombstones' as const], 'readwrite');
    const ts = now();
    const keep = new Set(DATA_STORES.flatMap((s) => (data[s] as { id: string }[]).map((x) => x.id)));
    const tomb = tx.objectStore('tombstones');
    for (const s of DATA_STORES) {
      for (const key of await tx.objectStore(s).getAllKeys()) if (!keep.has(key)) await tomb.put({ id: key, at: ts });
    }
    for (const id of keep) await tomb.delete(id);
    await Promise.all(STORES.map((s) => tx.objectStore(s).clear()));
    const stamp = <T extends object>(x: T): T => (opts.markNewest ? { ...x, updatedAt: ts } : x);
    for (const a of data.areas) await tx.objectStore('areas').put(stamp(a));
    for (const g of data.goals) await tx.objectStore('goals').put(stamp(g));
    for (const a of data.activities) await tx.objectStore('activities').put(stamp(a));
    for (const j of data.journal) await tx.objectStore('journal').put(stamp(j));
    for (const p of data.dailyPriorities) await tx.objectStore('dailyPriorities').put(stamp(p));
    for (const w of data.weekPlans) await tx.objectStore('weekPlans').put(stamp(w));
    await tx.objectStore('settings').put(data.settings);
    await tx.done;
  }

  /**
   * Führt einen entfernten Datenstand atomar mit dem lokalen zusammen (eine Transaktion,
   * damit keine gleichzeitige Eingabe verloren geht). Liefert den zusammengeführten Stand.
   */
  async applyMerge(remote: SyncData | null, remoteTombstones: Tombstone[]): Promise<{ data: SyncData; tombstones: Tombstone[]; changed: boolean }> {
    const tx = this.db.transaction([...DATA_STORES, 'tombstones' as const], 'readwrite');
    const local = {} as Record<string, { id: string }[]>;
    for (const s of DATA_STORES) local[s] = await tx.objectStore(s).getAll();
    const tombstones = mergeTombstones(await tx.objectStore('tombstones').getAll(), remoteTombstones);
    const merged = mergeSyncData(local as unknown as SyncData, remote ?? EMPTY_SYNC_DATA, tombstones);

    let changed = false;
    for (const s of DATA_STORES) {
      const before = new Map(local[s].map((x) => [x.id, JSON.stringify(x)]));
      const after = merged[s] as { id: string }[];
      const afterIds = new Set(after.map((x) => x.id));
      for (const item of after) {
        if (before.get(item.id) !== JSON.stringify(item)) {
          await tx.objectStore(s).put(item as never);
          changed = true;
        }
      }
      for (const id of before.keys()) {
        if (!afterIds.has(id)) {
          await tx.objectStore(s).delete(id);
          changed = true;
        }
      }
    }
    for (const t of remoteTombstones) await tx.objectStore('tombstones').put(t);
    await tx.done;
    return { data: merged, tombstones, changed };
  }
}
