import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Repository } from '../data/repository';
import { MAX_DAILY_PRIORITIES, SUGGESTED_AREAS } from '../domain/defaults';
import { defaultSettings, newActivity, newArea, now, uid } from '../domain/factories';
import { today, toISODate } from '../domain/dates';
import { withValueLog } from '../domain/selectors';
import { buildBackup, validateBackup } from '../domain/validation';
import type {
  Activity,
  Area,
  DataSnapshot,
  Goal,
  JournalEntry,
  RunningTimer,
  Settings,
  WeekPlan,
} from '../domain/types';

type LifecycleStore = 'areas' | 'goals' | 'activities' | 'journal';

/** Wird nach jeder lokalen Änderung ausgelöst – die Synchronisation hört darauf. */
export const CHANGE_EVENT = 'danish-os:changed';

export interface Store {
  data: DataSnapshot;
  ready: boolean;
  persisted: boolean | null;
  /** Direkter Zugriff für die Synchronisation */
  repository: Repository | null;
  reload(): Promise<void>;
  completeOnboarding(areaNames: string[]): Promise<void>;
  saveArea(a: Area): Promise<void>;
  moveArea(id: string, dir: -1 | 1): Promise<void>;
  saveGoal(g: Goal): Promise<void>;
  toggleMilestone(goalId: string, milestoneId: string): Promise<void>;
  toggleBinary(goalId: string): Promise<void>;
  saveActivity(a: Activity): Promise<void>;
  saveJournal(j: JournalEntry): Promise<void>;
  archive(store: LifecycleStore, id: string): Promise<void>;
  unarchive(store: LifecycleStore, id: string): Promise<void>;
  remove(store: LifecycleStore, id: string): Promise<void>;
  restore(store: LifecycleStore, id: string): Promise<void>;
  purge(store: LifecycleStore, id: string): Promise<void>;
  addDailyPriority(text: string, goalId?: string | null, date?: string): Promise<boolean>;
  toggleDailyPriority(id: string): Promise<void>;
  deleteDailyPriority(id: string): Promise<void>;
  saveWeekPlan(p: WeekPlan): Promise<void>;
  updateSettings(patch: Partial<Settings>): Promise<void>;
  startTimer(t: Omit<RunningTimer, 'startedAt'>): Promise<void>;
  stopTimer(): Promise<Activity | null>;
  cancelTimer(): Promise<void>;
  exportBackup(): string;
  importBackup(json: string): Promise<{ ok: true } | { ok: false; errors: string[] }>;
  resetAll(): Promise<void>;
}

const Ctx = createContext<Store | null>(null);

const EMPTY: DataSnapshot = {
  areas: [],
  goals: [],
  activities: [],
  journal: [],
  dailyPriorities: [],
  weekPlans: [],
  settings: {
    id: 'settings',
    theme: 'system',
    widgets: [],
    onboarded: true,
    timer: null,
    sync: { enabled: false, provider: null },
  },
};

export function StoreProvider({ children, dbName }: { children: ReactNode; dbName?: string }) {
  const repoRef = useRef<Repository | null>(null);
  const [data, setData] = useState<DataSnapshot>(EMPTY);
  const [ready, setReady] = useState(false);
  const [persisted, setPersisted] = useState<boolean | null>(null);

  const reload = useCallback(async () => {
    if (repoRef.current) setData(await repoRef.current.loadAll());
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const repo = await Repository.open(dbName);
      if (cancelled) return repo.close();
      repoRef.current = repo;
      setData(await repo.loadAll());
      setReady(true);
      // Dauerhafte Speicherung anfordern, damit der Browser die Daten nicht automatisch verwirft.
      try {
        if (navigator.storage?.persist) setPersisted(await navigator.storage.persist());
      } catch {
        setPersisted(false);
      }
    })();
    return () => {
      cancelled = true;
      repoRef.current?.close();
      repoRef.current = null;
    };
  }, [dbName]);

  const repo = () => {
    if (!repoRef.current) throw new Error('Datenbank noch nicht bereit');
    return repoRef.current;
  };

  /** Führt eine Schreiboperation aus und lädt den Bestand neu (Single Source of Truth = IndexedDB). */
  const run = useCallback(
    async <T,>(fn: (r: Repository) => Promise<T>): Promise<T> => {
      const res = await fn(repo());
      await reload();
      window.dispatchEvent(new Event(CHANGE_EVENT));
      return res;
    },
    [reload],
  );

  const store = useMemo<Store>(() => {
    const goalById = (id: string) => data.goals.find((g) => g.id === id);

    return {
      data,
      ready,
      persisted,
      repository: repoRef.current,
      reload,

      completeOnboarding: (names) =>
        run(async (r) => {
          let order = data.areas.length;
          for (const name of names) {
            const s = SUGGESTED_AREAS.find((x) => x.name === name);
            await r.putArea(newArea({ name, color: s?.color ?? '#6b7280', icon: s?.icon ?? 'circle', order: order++ }));
          }
          await r.putSettings({ ...data.settings, onboarded: true });
        }),

      saveArea: (a) => run((r) => r.putArea(a)),

      moveArea: (id, dir) =>
        run(async (r) => {
          const ids = data.areas.filter((a) => !a.deletedAt).map((a) => a.id);
          const i = ids.indexOf(id);
          const j = i + dir;
          if (i < 0 || j < 0 || j >= ids.length) return;
          [ids[i], ids[j]] = [ids[j], ids[i]];
          await r.reorderAreas(ids);
        }),

      saveGoal: (g) => run((r) => r.putGoal(withValueLog(goalById(g.id), g))),

      toggleMilestone: (goalId, msId) =>
        run(async (r) => {
          const g = goalById(goalId);
          if (!g) return;
          await r.putGoal({
            ...g,
            milestones: g.milestones.map((m) => (m.id === msId ? { ...m, doneAt: m.doneAt ? null : now() } : m)),
          });
        }),

      toggleBinary: (goalId) =>
        run(async (r) => {
          const g = goalById(goalId);
          if (!g) return;
          const done = !g.completedAt;
          await r.putGoal({ ...g, completedAt: done ? now() : null, status: done ? 'done' : 'active' });
        }),

      saveActivity: (a) => run((r) => r.putActivity(a)),
      saveJournal: (j) => run((r) => r.putJournal(j)),

      archive: (s, id) => run((r) => r.archive(s, id)),
      unarchive: (s, id) => run((r) => r.unarchive(s, id)),
      remove: (s, id) => run((r) => r.softDelete(s, id)),
      restore: (s, id) => run((r) => r.restore(s, id)),
      purge: (s, id) => run((r) => r.purge(s, id)),

      addDailyPriority: (text, goalId = null, date = today()) =>
        run(async (r) => {
          const count = data.dailyPriorities.filter((p) => p.date === date).length;
          if (count >= MAX_DAILY_PRIORITIES || !text.trim()) return false;
          await r.putDailyPriority({ id: uid(), date, text: text.trim(), done: false, goalId });
          return true;
        }),
      toggleDailyPriority: (id) =>
        run(async (r) => {
          const p = data.dailyPriorities.find((x) => x.id === id);
          if (p) await r.putDailyPriority({ ...p, done: !p.done });
        }),
      deleteDailyPriority: (id) => run((r) => r.deleteDailyPriority(id)),

      saveWeekPlan: (p) => run((r) => r.putWeekPlan(p)),

      updateSettings: (patch) => run((r) => r.putSettings({ ...data.settings, ...patch })),

      startTimer: (t) => run((r) => r.putSettings({ ...data.settings, timer: { ...t, startedAt: now() } })),

      stopTimer: () =>
        run(async (r) => {
          const t = data.settings.timer;
          if (!t) return null;
          const minutes = Math.max(1, Math.round((Date.now() - new Date(t.startedAt).getTime()) / 60000));
          const act = newActivity({
            areaId: t.areaId,
            goalId: t.goalId ?? null,
            note: t.note,
            durationMinutes: minutes,
            date: toISODate(new Date(t.startedAt)),
          });
          await r.putActivity(act);
          await r.putSettings({ ...data.settings, timer: null });
          return act;
        }),

      cancelTimer: () => run((r) => r.putSettings({ ...data.settings, timer: null })),

      exportBackup: () => JSON.stringify(buildBackup(data), null, 2),

      importBackup: async (json) => {
        let parsed: unknown;
        try {
          parsed = JSON.parse(json);
        } catch {
          return { ok: false as const, errors: ['Die Datei ist kein gültiges JSON.'] };
        }
        const res = validateBackup(parsed);
        if (!res.ok) return res;
        await run((r) => r.replaceAll(res.data, { markNewest: true }));
        return { ok: true as const };
      },

      resetAll: () =>
        run((r) =>
          r.replaceAll({ areas: [], goals: [], activities: [], journal: [], dailyPriorities: [], weekPlans: [], settings: defaultSettings() }),
        ),
    };
  }, [data, ready, persisted, run, reload]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore außerhalb von StoreProvider');
  return s;
}
