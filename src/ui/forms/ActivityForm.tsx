import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { newActivity } from '../../domain/factories';
import { activeAreas, currentGoals, liveGoals } from '../../domain/selectors';
import { goalUnit } from '../../domain/progress';
import type { Activity } from '../../domain/types';
import { useStore } from '../../state/store';
import { useFeedback } from '../components/feedback';
import { Button, Field, Modal, cx } from '../components/ui';

const DURATIONS = [15, 30, 45, 60, 90, 120];
const LAST_AREA_KEY = 'danish-os:last-area';

export function ActivityForm({ initial, editing, onDone }: { initial: Activity; editing: boolean; onDone: () => void }) {
  const { data, saveActivity } = useStore();
  const { toast } = useFeedback();
  const [a, setA] = useState<Activity>(initial);
  const [error, setError] = useState<string | null>(null);

  const areas = activeAreas(data.areas);
  const areaOptions = areas.some((x) => x.id === a.areaId)
    ? areas
    : [...areas, ...data.areas.filter((x) => x.id === a.areaId)];
  const area = data.areas.find((x) => x.id === a.areaId);
  const goals = (editing ? liveGoals(data) : currentGoals(data)).filter(
    (g) => g.areaId === a.areaId && (!g.archived || g.id === initial.goalId),
  );
  const goal = goals.find((g) => g.id === a.goalId);
  const metric = area?.metrics.find((m) => m.id === a.metricId);
  const quantityUnit = metric?.unit ?? (goal && goal.type === 'quantitative' ? goalUnit(goal) : '');

  const set = <K extends keyof Activity>(k: K, v: Activity[K]) => setA((p) => ({ ...p, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!a.areaId) return setError('Bitte einen Lebensbereich wählen.');
    if (!a.date) return setError('Bitte ein Datum wählen.');
    if (a.durationMinutes === 0 && a.quantity == null && !a.goalId)
      return setError('Bitte eine Dauer, eine Menge oder ein Ziel angeben.');
    await saveActivity(a);
    localStorage.setItem(LAST_AREA_KEY, a.areaId);
    toast(editing ? 'Aktivität gespeichert' : 'Aktivität erfasst');
    onDone();
  };

  if (!area) {
    return <p className="text-sm text-muted">Lege zuerst unter „Lebensbereiche“ einen Bereich an.</p>;
  }

  return (
    <form id="activity-form" onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Datum">
          <input type="date" className="input" value={a.date} required onChange={(e) => set('date', e.target.value)} />
        </Field>
        <Field label="Lebensbereich">
          <select
            className="input"
            value={a.areaId}
            onChange={(e) => setA((p) => ({ ...p, areaId: e.target.value, goalId: null, metricId: null }))}
          >
            {areaOptions.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Ziel (optional)">
        <select className="input" value={a.goalId ?? ''} onChange={(e) => set('goalId', e.target.value || null)}>
          <option value="">— ohne Ziel —</option>
          {goals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Dauer (Minuten)">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="number"
            min={0}
            step={5}
            inputMode="numeric"
            aria-label="Dauer in Minuten"
            className="input w-24"
            value={a.durationMinutes}
            onChange={(e) => set('durationMinutes', Math.max(0, Number(e.target.value) || 0))}
          />
          {DURATIONS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => set('durationMinutes', d)}
              aria-pressed={a.durationMinutes === d}
              className={cx(
                'h-8 rounded-md border px-2.5 text-xs',
                a.durationMinutes === d ? 'border-ink bg-ink text-bg' : 'border-line text-muted hover:text-ink',
              )}
            >
              {d < 60 ? `${d} min` : `${d / 60} h`}
            </button>
          ))}
        </div>
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label={`Menge / Leistung${quantityUnit ? ` (${quantityUnit})` : ''}`} hint="optional">
          <input
            type="number"
            step="any"
            className="input"
            value={a.quantity ?? ''}
            onChange={(e) => set('quantity', e.target.value === '' ? null : Number(e.target.value))}
          />
        </Field>
        <Field label="Zählt auf Kennzahl" hint="optional">
          <select
            className="input"
            value={a.metricId ?? ''}
            onChange={(e) => set('metricId', e.target.value || null)}
            disabled={!area.metrics.length}
          >
            <option value="">{area.metrics.length ? '— keine —' : 'Keine Kennzahlen definiert'}</option>
            {area.metrics.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.unit})
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Beschreibung (optional)">
        <input className="input" value={a.note} onChange={(e) => set('note', e.target.value)} placeholder="Was hast du gemacht?" />
      </Field>

      {error && (
        <p role="alert" className="text-sm text-accent">
          {error}
        </p>
      )}
    </form>
  );
}

// ---------- Globale Schnellerfassung ----------

interface Capture {
  openActivity(prefill?: Partial<Activity>): void;
  editActivity(a: Activity): void;
}
const CaptureCtx = createContext<Capture | null>(null);

export function CaptureProvider({ children }: { children: ReactNode }) {
  const { data } = useStore();
  const [current, setCurrent] = useState<{ activity: Activity; editing: boolean } | null>(null);

  const openActivity = useCallback(
    (prefill: Partial<Activity> = {}) => {
      const areas = activeAreas(data.areas);
      const last = localStorage.getItem(LAST_AREA_KEY);
      const areaId = prefill.areaId ?? (areas.some((a) => a.id === last) ? last! : (areas[0]?.id ?? ''));
      setCurrent({ activity: newActivity({ durationMinutes: 30, ...prefill, areaId }), editing: false });
    },
    [data.areas],
  );
  const editActivity = useCallback((a: Activity) => setCurrent({ activity: a, editing: true }), []);

  // Tastenkürzel "n" öffnet die Schnellerfassung (außer beim Tippen).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== 'n' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable) return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      openActivity();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [openActivity]);

  return (
    <CaptureCtx.Provider value={{ openActivity, editActivity }}>
      {children}
      <Modal
        open={!!current}
        onClose={() => setCurrent(null)}
        title={current?.editing ? 'Aktivität bearbeiten' : 'Aktivität erfassen'}
        footer={
          <>
            <Button onClick={() => setCurrent(null)}>Abbrechen</Button>
            <Button variant="primary" type="submit" form="activity-form">
              Speichern
            </Button>
          </>
        }
      >
        {current && (
          <ActivityForm
            key={current.activity.id}
            initial={current.activity}
            editing={current.editing}
            onDone={() => setCurrent(null)}
          />
        )}
      </Modal>
    </CaptureCtx.Provider>
  );
}

export function useCapture() {
  const c = useContext(CaptureCtx);
  if (!c) throw new Error('useCapture außerhalb von CaptureProvider');
  return c;
}
