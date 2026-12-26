import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { AGGREGATION_LABELS, AREA_COLORS } from '../../domain/defaults';
import { uid } from '../../domain/factories';
import type { Area, MetricAggregation, MetricDef, MetricPeriod } from '../../domain/types';
import { useStore } from '../../state/store';
import { useFeedback } from '../components/feedback';
import { AREA_ICONS, AreaIcon } from '../components/icons';
import { Field, IconButton, cx } from '../components/ui';

export function AreaForm({ initial, onDone }: { initial: Area; onDone: () => void }) {
  const { saveArea } = useStore();
  const { toast } = useFeedback();
  const [a, setA] = useState<Area>(initial);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof Area>(k: K, v: Area[K]) => setA((p) => ({ ...p, [k]: v }));
  const setMetric = (id: string, patch: Partial<MetricDef>) =>
    set('metrics', a.metrics.map((m) => (m.id === id ? { ...m, ...patch } : m)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!a.name.trim()) return setError('Bitte einen Namen eingeben.');
    const metrics = a.metrics.filter((m) => m.name.trim());
    if (metrics.some((m) => !m.unit.trim())) return setError('Jede Kennzahl braucht eine Einheit.');
    await saveArea({ ...a, name: a.name.trim(), metrics });
    toast('Lebensbereich gespeichert');
    onDone();
  };

  return (
    <form id="area-form" onSubmit={submit} className="space-y-5">
      <Field label="Name">
        <input className="input" value={a.name} onChange={(e) => set('name', e.target.value)} placeholder="z. B. Sprachen lernen" />
      </Field>

      <fieldset>
        <legend className="mb-2 text-xs font-medium text-muted">Farbe</legend>
        <div className="flex flex-wrap items-center gap-2">
          {AREA_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Farbe ${c}`}
              aria-pressed={a.color === c}
              onClick={() => set('color', c)}
              className={cx('h-7 w-7 rounded-full ring-offset-2 ring-offset-surface', a.color === c && 'ring-2 ring-ink')}
              style={{ background: c }}
            />
          ))}
          <label className="ml-1 inline-flex items-center gap-1 text-xs text-muted">
            eigene
            <input type="color" value={a.color} onChange={(e) => set('color', e.target.value)} className="h-7 w-9 cursor-pointer rounded border border-line bg-transparent" />
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-xs font-medium text-muted">Icon</legend>
        <div className="grid grid-cols-8 gap-1.5">
          {Object.keys(AREA_ICONS).map((k) => (
            <button
              key={k}
              type="button"
              aria-label={`Icon ${k}`}
              aria-pressed={a.icon === k}
              onClick={() => set('icon', k)}
              className={cx(
                'flex h-9 items-center justify-center rounded-lg border',
                a.icon === k ? 'border-transparent' : 'border-line text-muted hover:text-ink',
              )}
              style={a.icon === k ? { background: a.color + '22', color: a.color, borderColor: a.color } : undefined}
            >
              <AreaIcon name={k} size={16} />
            </button>
          ))}
        </div>
      </fieldset>

      <Field label="Wochenbudget (Stunden, optional)" hint="Grundlage für den Soll-Ist-Vergleich der investierten Zeit">
        <input
          type="number"
          min={0}
          step={0.5}
          className="input w-40"
          value={a.weeklyTargetMinutes ? a.weeklyTargetMinutes / 60 : ''}
          onChange={(e) => set('weeklyTargetMinutes', e.target.value === '' ? null : Math.round(Number(e.target.value) * 60))}
        />
      </Field>

      <fieldset>
        <legend className="mb-1 text-xs font-medium text-muted">Eigene Kennzahlen</legend>
        <p className="mb-3 text-xs text-faint">
          z. B. „Gelesene Seiten“ (Summe/Woche) oder „Sparquote %“ (letzter Wert/Monat). Werte kommen aus erfassten Aktivitäten mit Menge.
        </p>
        <div className="space-y-3">
          {a.metrics.map((m) => (
            <div key={m.id} className="rounded-lg border border-line p-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_6rem_auto]">
                <input className="input" placeholder="Name" aria-label="Name der Kennzahl" value={m.name} onChange={(e) => setMetric(m.id, { name: e.target.value })} />
                <input className="input" placeholder="Einheit" aria-label="Einheit" value={m.unit} onChange={(e) => setMetric(m.id, { unit: e.target.value })} />
                <IconButton label="Kennzahl entfernen" onClick={() => set('metrics', a.metrics.filter((x) => x.id !== m.id))} className="justify-self-end">
                  <Trash2 size={15} />
                </IconButton>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <select className="input" aria-label="Aggregation" value={m.aggregation} onChange={(e) => setMetric(m.id, { aggregation: e.target.value as MetricAggregation })}>
                  {Object.entries(AGGREGATION_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <select className="input" aria-label="Periode" value={m.period} onChange={(e) => setMetric(m.id, { period: e.target.value as MetricPeriod })}>
                  <option value="week">pro Woche</option>
                  <option value="month">pro Monat</option>
                </select>
                <input
                  type="number"
                  step="any"
                  className="input"
                  placeholder="Soll (optional)"
                  aria-label="Sollwert"
                  value={m.target ?? ''}
                  onChange={(e) => setMetric(m.id, { target: e.target.value === '' ? null : Number(e.target.value) })}
                />
                <label className="flex items-center gap-2 text-xs text-muted">
                  <input type="checkbox" checked={m.showOnDashboard} onChange={(e) => setMetric(m.id, { showOnDashboard: e.target.checked })} />
                  Auf Dashboard
                </label>
              </div>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-ink"
          onClick={() =>
            set('metrics', [
              ...a.metrics,
              { id: uid(), name: '', unit: '', aggregation: 'sum', period: 'week', target: null, showOnDashboard: true },
            ])
          }
        >
          <Plus size={14} /> Kennzahl hinzufügen
        </button>
      </fieldset>

      {error && (
        <p role="alert" className="text-sm text-accent">
          {error}
        </p>
      )}
    </form>
  );
}
