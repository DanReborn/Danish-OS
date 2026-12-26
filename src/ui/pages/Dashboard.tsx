import { ArrowDown, ArrowUp, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { WIDGET_LABELS } from '../../domain/defaults';
import { endOfWeek, fmtHours, fmtLong, isoWeek, startOfWeek, today } from '../../domain/dates';
import { goalProgress } from '../../domain/progress';
import { activeAreas, currentGoals } from '../../domain/selectors';
import { activitiesInRange, currentStreak, totalMinutes } from '../../domain/stats';
import type { WidgetConfig } from '../../domain/types';
import { useStore } from '../../state/store';
import { Gauge } from '../components/progress';
import { Button, IconButton, Modal, cx } from '../components/ui';
import { WIDGETS } from '../widgets/widgets';

export function DashboardPage() {
  const { data } = useStore();
  const [customize, setCustomize] = useState(false);
  const d = today();
  const visible = data.settings.widgets.filter((w) => w.visible);

  return (
    <>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-caps">KW {isoWeek(d)} · {fmtLong(d)}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Cockpit</h1>
        </div>
        <Button size="sm" variant="ghost" onClick={() => setCustomize(true)}>
          <SlidersHorizontal size={14} /> Dashboard anpassen
        </Button>
      </div>

      <Instruments />

      <div className="mt-6 grid gap-5 lg:grid-flow-row-dense lg:grid-cols-3">
        {visible.map((w) => {
          const W = WIDGETS[w.type];
          return <W key={w.type} />;
        })}
      </div>
      {visible.length === 0 && <p className="mt-6 text-sm text-muted">Alle Widgets sind ausgeblendet. Über „Dashboard anpassen“ kannst du sie einblenden.</p>}

      <Modal open={customize} onClose={() => setCustomize(false)} title="Dashboard anpassen" footer={<Button variant="primary" onClick={() => setCustomize(false)}>Fertig</Button>}>
        <WidgetConfigurator />
      </Modal>
    </>
  );
}

/** Kopfzeile mit Rundinstrumenten – nur wenn Daten vorhanden sind, sonst neutrale Anzeige. */
function Instruments() {
  const { data } = useStore();
  const d = today();
  const from = startOfWeek(d);
  const weekMin = totalMinutes(activitiesInRange(data.activities, from, endOfWeek(from)));
  const budget = activeAreas(data.areas).reduce((s, a) => s + (a.weeklyTargetMinutes ?? 0), 0);
  const prios = data.dailyPriorities.filter((p) => p.date === d);
  const measurable = currentGoals(data)
    .map((g) => goalProgress(g, data.activities))
    .filter((p) => p.kind === 'ratio');
  const avgGoal = measurable.length ? measurable.reduce((s, p) => s + (p.kind === 'ratio' ? p.ratio : 0), 0) / measurable.length : null;
  const streak = currentStreak(data.activities);

  const items = [
    budget > 0
      ? { ratio: weekMin / budget, center: fmtHours(weekMin), caption: `Woche · Soll ${fmtHours(budget)}` }
      : { ratio: 0, center: fmtHours(weekMin), caption: 'Woche · kein Budget', muted: true },
    prios.length
      ? { ratio: prios.filter((p) => p.done).length / prios.length, center: `${prios.filter((p) => p.done).length}/${prios.length}`, caption: 'Prioritäten heute' }
      : { ratio: 0, center: '–', caption: 'Prioritäten heute', muted: true },
    avgGoal != null
      ? { ratio: avgGoal, center: `${Math.round(avgGoal * 100)} %`, caption: `Ø ${measurable.length} messbare Ziele` }
      : { ratio: 0, center: '–', caption: 'Keine messbaren Ziele', muted: true },
    { ratio: Math.min(1, streak / 7), center: `${streak} T`, caption: 'Aktivitätsserie', muted: streak === 0 },
  ];

  return (
    <section aria-label="Kennzahlen-Übersicht" className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-surface p-4 sm:grid-cols-4">
      {items.map((i) => (
        <div key={i.caption} className={cx(i.muted && 'opacity-60')}>
          <Gauge ratio={i.ratio} center={i.center} caption={i.caption} size={118} />
        </div>
      ))}
    </section>
  );
}

export function WidgetConfigurator() {
  const { data, updateSettings } = useStore();
  const widgets = data.settings.widgets;
  const save = (w: WidgetConfig[]) => updateSettings({ widgets: w });
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= widgets.length) return;
    const next = [...widgets];
    [next[i], next[j]] = [next[j], next[i]];
    save(next);
  };
  return (
    <>
      <p className="mb-4 text-sm text-muted">Wähle, welche Kennzahlen und Diagramme auf deinem Cockpit erscheinen, und lege die Reihenfolge fest.</p>
      <ul className="divide-y divide-line">
        {widgets.map((w, i) => (
          <li key={w.type} className="flex items-center gap-3 py-2.5">
            <input
              id={`w-${w.type}`}
              type="checkbox"
              checked={w.visible}
              onChange={() => save(widgets.map((x) => (x.type === w.type ? { ...x, visible: !x.visible } : x)))}
              className="h-4 w-4"
            />
            <label htmlFor={`w-${w.type}`} className="min-w-0 flex-1">
              <div className="text-sm font-medium">{WIDGET_LABELS[w.type].title}</div>
              <div className="text-xs text-faint">{WIDGET_LABELS[w.type].description}</div>
            </label>
            <IconButton label="Nach oben" disabled={i === 0} onClick={() => move(i, -1)}>
              <ArrowUp size={15} />
            </IconButton>
            <IconButton label="Nach unten" disabled={i === widgets.length - 1} onClick={() => move(i, 1)}>
              <ArrowDown size={15} />
            </IconButton>
          </li>
        ))}
      </ul>
    </>
  );
}
