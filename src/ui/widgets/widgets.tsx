import { ArrowRight, Check, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { MAX_DAILY_PRIORITIES, WIDGET_LABELS } from '../../domain/defaults';
import { newActivity } from '../../domain/factories';
import { endOfWeek, fmtDate, fmtHours, fmtMinutes, fmtNumber, fmtWeekday, startOfWeek, today } from '../../domain/dates';
import { goalProgress, habitDaysInWeek, upcomingDeadlines } from '../../domain/progress';
import { activeAreas, byPriority, currentGoals } from '../../domain/selectors';
import {
  activitiesInRange,
  currentStreak,
  dailySeries,
  metricValue,
  minutesByArea,
  regularityGrid,
  regularityRate,
  targetVsActual,
  totalMinutes,
} from '../../domain/stats';
import type { WidgetType } from '../../domain/types';
import { useStore } from '../../state/store';
import { navigate } from '../App';
import { RegularityGrid, StackedTimeBars, TargetActualBars, TimeDonut } from '../components/charts';
import { AreaBadge } from '../components/icons';
import { ProgressBar, ProgressView } from '../components/progress';
import { TimerPanel } from '../components/Timer';
import { Button, Card, Empty, IconButton, cx } from '../components/ui';
import { useCapture } from '../forms/ActivityForm';

const t = (w: WidgetType) => WIDGET_LABELS[w].title;

function QuickAddWidget() {
  const { data, saveActivity } = useStore();
  const { openActivity } = useCapture();
  const d = today();
  const habits = currentGoals(data).filter((g) => g.type === 'habit');
  const doneToday = (gid: string) => data.activities.some((a) => !a.deletedAt && a.goalId === gid && a.date === d);
  return (
    <Card title={t('quickAdd')} action={<Button size="sm" onClick={() => openActivity()}><Plus size={14} /> Manuell</Button>}>
      <TimerPanel />
      {habits.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <p className="label-caps mb-2">Gewohnheiten heute</p>
          <div className="flex flex-wrap gap-2">
            {habits.map((g) => {
              const done = doneToday(g.id);
              return (
                <button
                  key={g.id}
                  type="button"
                  disabled={done}
                  aria-pressed={done}
                  onClick={() => saveActivity(newCheckIn(g.areaId, g.id))}
                  className={cx(
                    'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs',
                    done ? 'border-transparent bg-ok/15 text-ok' : 'border-line text-muted hover:border-ink hover:text-ink',
                  )}
                >
                  {done && <Check size={12} />} {g.title}
                  <span className="num text-faint">
                    {habitDaysInWeek(g, data.activities, d)}/{g.targetValue}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
}

const newCheckIn = (areaId: string, goalId: string) => newActivity({ areaId, goalId, durationMinutes: 0, note: 'Gewohnheit erledigt' });

function PrioritiesWidget() {
  const { data, addDailyPriority, toggleDailyPriority, deleteDailyPriority } = useStore();
  const [text, setText] = useState('');
  const list = data.dailyPriorities.filter((p) => p.date === today());
  const full = list.length >= MAX_DAILY_PRIORITIES;
  return (
    <Card title={t('priorities')} subtitle={`${list.filter((p) => p.done).length} von ${list.length} erledigt · max. ${MAX_DAILY_PRIORITIES}`}>
      <ol className="space-y-2">
        {list.map((p, i) => (
          <li key={p.id} className="group flex items-center gap-3">
            <span className="num w-4 text-xs text-faint">{i + 1}</span>
            <button
              type="button"
              role="checkbox"
              aria-checked={p.done}
              aria-label={`${p.text} erledigt`}
              onClick={() => toggleDailyPriority(p.id)}
              className={cx('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border', p.done ? 'border-ink bg-ink text-bg' : 'border-line')}
            >
              {p.done && <Check size={13} />}
            </button>
            <span className={cx('flex-1 text-sm', p.done && 'text-faint line-through')}>{p.text}</span>
            <IconButton label="Priorität entfernen" onClick={() => deleteDailyPriority(p.id)} className="opacity-0 group-hover:opacity-100 focus:opacity-100">
              <Trash2 size={14} />
            </IconButton>
          </li>
        ))}
      </ol>
      {!full ? (
        <form
          className="mt-3 flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await addDailyPriority(text)) setText('');
          }}
        >
          <input className="input" placeholder="Was ist heute wirklich wichtig?" value={text} onChange={(e) => setText(e.target.value)} aria-label="Neue Tagespriorität" />
          <Button type="submit" disabled={!text.trim()}>
            <Plus size={14} />
          </Button>
        </form>
      ) : (
        <p className="mt-3 text-xs text-faint">Drei Prioritäten reichen. Fokus statt Liste.</p>
      )}
    </Card>
  );
}

function AreasWidget() {
  const { data } = useStore();
  const areas = activeAreas(data.areas);
  const from = startOfWeek(today());
  const acts = activitiesInRange(data.activities, from, endOfWeek(from));
  const goals = currentGoals(data);
  return (
    <Card title={t('areas')} subtitle="Diese Woche" action={<a href="#/areas" className="text-xs text-muted hover:text-ink">Verwalten</a>} className="lg:col-span-2">
      {areas.length === 0 ? (
        <Empty action={<Button size="sm" onClick={() => navigate('areas')}>Bereich anlegen</Button>}>Noch keine aktiven Lebensbereiche.</Empty>
      ) : (
        <ul className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
          {areas.map((a) => {
            const min = totalMinutes(acts.filter((x) => x.areaId === a.id));
            const n = goals.filter((g) => g.areaId === a.id).length;
            return (
              <li key={a.id} className="flex items-center gap-3">
                <AreaBadge color={a.color} icon={a.icon} size={34} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-medium">{a.name}</span>
                    <span className="num shrink-0 text-xs text-muted">
                      {min ? fmtMinutes(min) : '–'}
                      {a.weeklyTargetMinutes ? ` / ${fmtHours(a.weeklyTargetMinutes)}` : ''}
                    </span>
                  </div>
                  {a.weeklyTargetMinutes ? (
                    <div className="mt-1.5">
                      <ProgressBar ratio={min / a.weeklyTargetMinutes} color={a.color} label={`${a.name}: Wochenbudget`} />
                    </div>
                  ) : (
                    <div className="mt-0.5 text-xs text-faint">{n === 1 ? '1 aktives Ziel' : `${n} aktive Ziele`}</div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function GoalsWidget() {
  const { data } = useStore();
  const goals = currentGoals(data).sort(byPriority).slice(0, 6);
  return (
    <Card title={t('goals')} action={<a href="#/goals" className="text-xs text-muted hover:text-ink">Alle Ziele</a>}>
      {goals.length === 0 ? (
        <Empty action={<Button size="sm" onClick={() => navigate('goals', 'new')}>Ziel anlegen</Button>}>Noch keine aktiven Ziele.</Empty>
      ) : (
        <ul className="space-y-4">
          {goals.map((g) => {
            const area = data.areas.find((a) => a.id === g.areaId);
            return (
              <li key={g.id}>
                <a href={`#/goals/${g.id}`} className="block rounded-md hover:opacity-80">
                  <div className="mb-1.5 flex items-center gap-2 text-sm">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: area?.color }} />
                    <span className="flex-1 truncate font-medium">{g.title}</span>
                  </div>
                  <ProgressView progress={goalProgress(g, data.activities)} color={area?.color} compact />
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function DeadlinesWidget() {
  const { data } = useStore();
  const items = upcomingDeadlines(currentGoals(data)).slice(0, 7);
  return (
    <Card title={t('deadlines')} subtitle="Nächste 30 Tage">
      {items.length === 0 ? (
        <Empty>Keine offenen Fristen. Zieldaten und Meilensteine kannst du bei Zielen festlegen.</Empty>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((d) => {
            const area = data.areas.find((a) => a.id === d.areaId);
            return (
              <li key={d.goalId + d.title + d.date} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className={cx('num w-14 shrink-0 text-xs font-semibold', d.daysLeft < 0 ? 'text-accent' : d.daysLeft <= 3 ? 'text-warn' : 'text-muted')}>
                  {d.daysLeft < 0 ? `${-d.daysLeft} T über` : d.daysLeft === 0 ? 'Heute' : `in ${d.daysLeft} T`}
                </div>
                <a href={`#/goals/${d.goalId}`} className="min-w-0 flex-1 hover:underline">
                  <div className="truncate text-sm">{d.title}</div>
                  <div className="truncate text-xs text-faint">
                    {d.kind === 'milestone' ? `Meilenstein · ${d.goalTitle}` : 'Zieldatum'} · {fmtDate(d.date)}
                  </div>
                </a>
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: area?.color }} />
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function WeekActivityWidget() {
  const { data } = useStore();
  const from = startOfWeek(today());
  const to = endOfWeek(from);
  const series = dailySeries(data.activities, data.areas, from, to).map((p) => ({ ...p, label: fmtWeekday(p.date) }));
  const total = series.reduce((s, p) => s + p.minutes, 0);
  const days = series.filter((p) => p.minutes > 0).length;
  const count = activitiesInRange(data.activities, from, to).length;
  return (
    <Card title={t('weekActivity')} className="lg:col-span-2" action={<a href="#/stats" className="text-xs text-muted hover:text-ink">Statistik <ArrowRight size={12} className="inline" /></a>}>
      <div className="mb-4 flex gap-8">
        <Mini label="Erfasste Zeit" value={fmtHours(total)} />
        <Mini label="Aktive Tage" value={`${days} / 7`} />
        <Mini label="Einträge" value={String(count)} />
      </div>
      {count === 0 ? <Empty>Diese Woche wurde noch nichts erfasst.</Empty> : <StackedTimeBars data={series} areas={data.areas} height={200} />}
    </Card>
  );
}

function TimeByAreaWidget() {
  const { data } = useStore();
  const from = startOfWeek(today());
  const rows = minutesByArea(data.activities, data.areas, from, endOfWeek(from));
  return (
    <Card title={t('timeByArea')} subtitle="Diese Woche">
      {rows.length === 0 ? <Empty>Noch keine Zeit erfasst.</Empty> : <TimeDonut data={rows} height={150} />}
    </Card>
  );
}

function TargetVsActualWidget() {
  const { data } = useStore();
  const rows = targetVsActual(activeAreas(data.areas), data.activities);
  return (
    <Card title={t('targetVsActual')} subtitle="Wochenbudget vs. erfasste Zeit">
      {rows.length === 0 ? (
        <Empty action={<Button size="sm" onClick={() => navigate('areas')}>Budget festlegen</Button>}>Lege bei einem Lebensbereich ein Wochenbudget fest.</Empty>
      ) : (
        <TargetActualBars data={rows} />
      )}
    </Card>
  );
}

function RegularityWidget() {
  const { data } = useStore();
  const grid = regularityGrid(data.activities, 12);
  const streak = currentStreak(data.activities);
  const rate = regularityRate(data.activities, 28);
  return (
    <Card title={t('regularity')} subtitle="Letzte 12 Wochen">
      <div className="mb-4 flex gap-8">
        <Mini label="Serie" value={`${streak} ${streak === 1 ? 'Tag' : 'Tage'}`} />
        <Mini label="Aktiv (28 T)" value={`${Math.round(rate * 100)} %`} />
      </div>
      <div className="overflow-x-auto">
        <RegularityGrid grid={grid} />
      </div>
    </Card>
  );
}

function MetricsWidget() {
  const { data } = useStore();
  const items = activeAreas(data.areas).flatMap((a) => a.metrics.filter((m) => m.showOnDashboard).map((m) => ({ a, m })));
  return (
    <Card title={t('metrics')}>
      {items.length === 0 ? (
        <Empty action={<Button size="sm" onClick={() => navigate('areas')}>Kennzahl definieren</Button>}>
          Definiere eigene Kennzahlen in einem Lebensbereich, z. B. „Gelesene Seiten“.
        </Empty>
      ) : (
        <ul className="space-y-4">
          {items.map(({ a, m }) => {
            const v = metricValue(m, data.activities);
            return (
              <li key={m.id}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm">{m.name}</span>
                  <span className="num text-sm font-semibold">
                    {v == null ? <span className="font-normal text-faint">keine Daten</span> : `${fmtNumber(v, 1)} ${m.unit}`}
                  </span>
                </div>
                <div className="mt-0.5 flex justify-between text-xs text-faint">
                  <span>
                    {a.name} · {m.period === 'week' ? 'diese Woche' : 'dieser Monat'}
                  </span>
                  {m.target != null && <span className="num">Soll {fmtNumber(m.target, 1)} {m.unit}</span>}
                </div>
                {m.target != null && v != null && (
                  <div className="mt-1.5">
                    <ProgressBar ratio={v / m.target} color={a.color} label={`${m.name} Soll-Ist`} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="label-caps">{label}</div>
      <div className="num mt-0.5 text-lg font-semibold">{value}</div>
    </div>
  );
}

export const WIDGETS: Record<WidgetType, () => React.JSX.Element> = {
  quickAdd: QuickAddWidget,
  priorities: PrioritiesWidget,
  areas: AreasWidget,
  goals: GoalsWidget,
  deadlines: DeadlinesWidget,
  weekActivity: WeekActivityWidget,
  timeByArea: TimeByAreaWidget,
  targetVsActual: TargetVsActualWidget,
  regularity: RegularityWidget,
  metrics: MetricsWidget,
};
