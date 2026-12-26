import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { GOAL_STATUS_LABELS, GOAL_TYPE_LABELS, PRIORITY_LABELS } from '../../domain/defaults';
import { uid } from '../../domain/factories';
import { activeAreas } from '../../domain/selectors';
import type { Goal, GoalStatus, GoalType, Milestone, Priority } from '../../domain/types';
import { useStore } from '../../state/store';
import { useFeedback } from '../components/feedback';
import { Field, IconButton } from '../components/ui';

const TARGET_LABEL: Partial<Record<GoalType, string>> = {
  quantitative: 'Zielwert',
  time: 'Zielwert (Stunden)',
  habit: 'Tage pro Woche',
};

export function GoalForm({ initial, onDone }: { initial: Goal; onDone: () => void }) {
  const { data, saveGoal } = useStore();
  const { toast } = useFeedback();
  const [g, setG] = useState<Goal>(initial);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof Goal>(k: K, v: Goal[K]) => setG((p) => ({ ...p, [k]: v }));

  const areas = activeAreas(data.areas);
  const areaOptions = areas.some((a) => a.id === g.areaId) ? areas : [...areas, ...data.areas.filter((a) => a.id === g.areaId)];
  const needsTarget = g.type === 'quantitative' || g.type === 'time' || g.type === 'habit';
  const hasManualValue = g.type === 'quantitative' || g.type === 'time' || g.type === 'percentage' || g.type === 'open';
  const hasUnit = g.type === 'quantitative' || g.type === 'open';

  const setMs = (id: string, patch: Partial<Milestone>) =>
    set('milestones', g.milestones.map((m) => (m.id === id ? { ...m, ...patch } : m)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!g.title.trim()) return setError('Bitte einen Titel eingeben.');
    if (!g.areaId) return setError('Bitte einen Lebensbereich wählen.');
    if (g.dueDate && g.dueDate < g.startDate) return setError('Das Zieldatum liegt vor dem Startdatum.');
    if (g.type === 'habit' && (!g.targetValue || g.targetValue < 1 || g.targetValue > 7))
      return setError('Gewohnheiten brauchen 1–7 Tage pro Woche als Zielwert.');
    if (g.type === 'percentage' && (g.currentValue < 0 || g.currentValue > 100))
      return setError('Prozentwert muss zwischen 0 und 100 liegen.');
    if (g.type === 'milestones' && g.milestones.filter((m) => m.title.trim()).length === 0)
      return setError('Bitte mindestens einen Meilenstein anlegen.');
    await saveGoal({
      ...g,
      title: g.title.trim(),
      targetValue: needsTarget ? g.targetValue : null,
      unit: hasUnit ? g.unit.trim() : '',
      milestones: g.milestones.filter((m) => m.title.trim()),
    });
    toast('Ziel gespeichert');
    onDone();
  };

  return (
    <form id="goal-form" onSubmit={submit} className="space-y-4">
      <Field label="Titel">
        <input className="input" value={g.title} onChange={(e) => set('title', e.target.value)} placeholder="z. B. 20 Case Studies lösen" />
      </Field>
      <Field label="Beschreibung (optional)">
        <textarea className="input min-h-16" value={g.description} onChange={(e) => set('description', e.target.value)} />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Lebensbereich">
          <select className="input" value={g.areaId} onChange={(e) => set('areaId', e.target.value)}>
            {areaOptions.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Zieltyp" hint={GOAL_TYPE_LABELS[g.type].hint}>
          <select
            className="input"
            value={g.type}
            onChange={(e) => {
              const type = e.target.value as GoalType;
              setG((p) => ({ ...p, type, targetValue: type === 'habit' ? (p.targetValue && p.targetValue <= 7 ? p.targetValue : 3) : p.targetValue }));
            }}
          >
            {Object.entries(GOAL_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {(needsTarget || hasManualValue || hasUnit) && (
        <div className="grid grid-cols-3 gap-3">
          {needsTarget && (
            <Field label={TARGET_LABEL[g.type] ?? 'Zielwert'}>
              <input
                type="number"
                step="any"
                min={0}
                max={g.type === 'habit' ? 7 : undefined}
                className="input"
                value={g.targetValue ?? ''}
                onChange={(e) => set('targetValue', e.target.value === '' ? null : Number(e.target.value))}
              />
            </Field>
          )}
          {hasManualValue && (
            <Field
              label={g.type === 'percentage' ? 'Aktuell (%)' : g.type === 'time' ? 'Bisher (h, manuell)' : 'Aktueller Wert'}
              hint={g.type === 'quantitative' || g.type === 'time' ? 'Aktivitäten werden addiert' : undefined}
            >
              <input
                type="number"
                step="any"
                className="input"
                value={g.currentValue}
                onChange={(e) => set('currentValue', Number(e.target.value) || 0)}
              />
            </Field>
          )}
          {hasUnit && (
            <Field label="Maßeinheit">
              <input className="input" value={g.unit} onChange={(e) => set('unit', e.target.value)} placeholder="z. B. Case Studies" />
            </Field>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Status">
          <select className="input" value={g.status} onChange={(e) => set('status', e.target.value as GoalStatus)}>
            {Object.entries(GOAL_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Priorität">
          <select className="input" value={g.priority} onChange={(e) => set('priority', e.target.value as Priority)}>
            {Object.entries(PRIORITY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Start">
          <input type="date" className="input" value={g.startDate} onChange={(e) => set('startDate', e.target.value)} />
        </Field>
        <Field label="Zieldatum">
          <input type="date" className="input" value={g.dueDate ?? ''} onChange={(e) => set('dueDate', e.target.value || null)} />
        </Field>
      </div>

      <fieldset>
        <legend className="mb-2 flex w-full items-center justify-between text-xs font-medium text-muted">
          <span>Meilensteine {g.type === 'milestones' ? '(bestimmen den Fortschritt)' : '(optional)'}</span>
        </legend>
        <ul className="space-y-2">
          {g.milestones.map((m) => (
            <li key={m.id} className="flex items-center gap-2">
              <input
                type="checkbox"
                aria-label="Meilenstein erledigt"
                checked={!!m.doneAt}
                onChange={() => setMs(m.id, { doneAt: m.doneAt ? null : new Date().toISOString() })}
                className="h-4 w-4 accent-[var(--ink)]"
              />
              <input className="input" value={m.title} placeholder="Meilenstein" onChange={(e) => setMs(m.id, { title: e.target.value })} />
              <input
                type="date"
                aria-label="Fällig am"
                className="input w-40"
                value={m.dueDate ?? ''}
                onChange={(e) => setMs(m.id, { dueDate: e.target.value || null })}
              />
              <IconButton label="Meilenstein entfernen" onClick={() => set('milestones', g.milestones.filter((x) => x.id !== m.id))}>
                <Trash2 size={15} />
              </IconButton>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-ink"
          onClick={() => set('milestones', [...g.milestones, { id: uid(), title: '', dueDate: null, doneAt: null }])}
        >
          <Plus size={14} /> Meilenstein hinzufügen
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
