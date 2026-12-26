import { Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  fmtDate,
  fmtHours,
  fmtMinutes,
  fmtNumber,
  fmtShort,
  startOfMonth,
  startOfWeek,
  today,
} from '../../domain/dates';
import { goalHistory, goalProgress, goalTarget, goalUnit } from '../../domain/progress';
import { activeAreas, byPriority, currentGoals, liveGoals } from '../../domain/selectors';
import {
  activitiesInRange,
  activeDays,
  currentStreak,
  dailySeries,
  metricSeries,
  minutesByArea,
  monthlySeries,
  regularityGrid,
  regularityRate,
  targetVsActual,
  toCSV,
  totalMinutes,
  weeklySeries,
} from '../../domain/stats';
import { useStore } from '../../state/store';
import { GoalHistoryChart, MetricChart, RegularityGrid, StackedTimeBars, TargetActualBars, TimeDonut } from '../components/charts';
import { ProgressView } from '../components/progress';
import { Button, Card, Empty, PageHeader, Segmented, Stat } from '../components/ui';
import { download } from '../download';

type Period = 'week' | 'month' | 'weeks12' | 'months12';

function rangeFor(p: Period, d: string): [string, string, string, string] {
  // [von, bis, Vorperiode von, Vorperiode bis]
  switch (p) {
    case 'week': {
      const s = startOfWeek(d);
      return [s, endOfWeek(s), addDays(s, -7), addDays(s, -1)];
    }
    case 'month': {
      const s = startOfMonth(d);
      const ps = addMonths(s, -1);
      return [s, endOfMonth(s), ps, endOfMonth(ps)];
    }
    case 'weeks12': {
      const s = addDays(startOfWeek(d), -77);
      return [s, endOfWeek(d), addDays(s, -84), addDays(s, -1)];
    }
    case 'months12': {
      const s = addMonths(d, -11);
      const ps = addMonths(s, -12);
      return [s, endOfMonth(d), ps, addDays(s, -1)];
    }
  }
}

export function StatsPage() {
  const { data } = useStore();
  const [period, setPeriod] = useState<Period>('week');
  const [areaId, setAreaId] = useState('all');
  const d = today();
  const [from, to, pFrom, pTo] = rangeFor(period, d);

  const areas = data.areas.filter((a) => !a.deletedAt && (areaId === 'all' || a.id === areaId));
  const acts = useMemo(
    () => data.activities.filter((a) => !a.deletedAt && (areaId === 'all' || a.areaId === areaId)),
    [data.activities, areaId],
  );
  const inRange = activitiesInRange(acts, from, to);
  const total = totalMinutes(inRange);
  const prevTotal = totalMinutes(activitiesInRange(acts, pFrom, pTo));
  const days = activeDays(acts, from, to).size;

  const series =
    period === 'week' || period === 'month'
      ? dailySeries(acts, areas, from, to).map((p) => ({ ...p, label: fmtShort(p.date) }))
      : period === 'weeks12'
        ? weeklySeries(acts, areas, 12, d)
        : monthlySeries(acts, areas, 12, d);
  const distribution = minutesByArea(acts, areas, from, to);
  const trend = weeklySeries(acts, areas, 12, d).map((p) => ({ label: p.label, hours: Math.round((p.minutes / 60) * 10) / 10 }));
  const trendAvg = trend.reduce((s, p) => s + p.hours, 0) / trend.length;
  const tva = targetVsActual(activeAreas(areas), acts, d);

  const goals = (areaId === 'all' ? currentGoals(data) : currentGoals(data).filter((g) => g.areaId === areaId)).sort(byPriority);
  const historyGoals = liveGoals(data).filter((g) => (areaId === 'all' || g.areaId === areaId) && goalHistory(g, data.activities).length >= 2);
  const [historyGoalId, setHistoryGoalId] = useState('');
  const historyGoal = historyGoals.find((g) => g.id === historyGoalId) ?? historyGoals[0];
  const metrics = activeAreas(areas).flatMap((a) => a.metrics.map((m) => ({ a, m })));

  const delta = total - prevTotal;
  const periodLabel = { week: 'Woche', month: 'Monat', weeks12: '12 Wochen', months12: '12 Monate' }[period];

  const exportTime = () => {
    const rows = series.map((p) => {
      const r: Record<string, string | number> = { zeitraum: String(p.label), gesamt: Math.round((Number(p.minutes) / 60) * 100) / 100 };
      areas.forEach((a) => (r[a.id] = Math.round((Number((p as Record<string, unknown>)[a.id] ?? 0) / 60) * 100) / 100));
      return r;
    });
    const cols = [{ key: 'zeitraum', label: 'Zeitraum' }, { key: 'gesamt', label: 'Gesamt (h)' }, ...areas.map((a) => ({ key: a.id, label: `${a.name} (h)` }))];
    download(`danish-os-zeit-${from}_${to}.csv`, toCSV(rows, cols), 'text/csv;charset=utf-8');
  };
  const exportActivities = () => {
    const rows = inRange
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((a) => {
        const area = data.areas.find((x) => x.id === a.areaId);
        const goal = data.goals.find((g) => g.id === a.goalId);
        const metric = area?.metrics.find((m) => m.id === a.metricId);
        return {
          datum: a.date,
          bereich: area?.name ?? '',
          ziel: goal?.title ?? '',
          minuten: a.durationMinutes,
          menge: a.quantity ?? null,
          einheit: metric?.unit ?? (goal?.type === 'quantitative' ? goal.unit : ''),
          kennzahl: metric?.name ?? '',
          beschreibung: a.note,
        };
      });
    download(
      `danish-os-aktivitaeten-${from}_${to}.csv`,
      toCSV(rows, [
        { key: 'datum', label: 'Datum' },
        { key: 'bereich', label: 'Lebensbereich' },
        { key: 'ziel', label: 'Ziel' },
        { key: 'minuten', label: 'Dauer (min)' },
        { key: 'menge', label: 'Menge' },
        { key: 'einheit', label: 'Einheit' },
        { key: 'kennzahl', label: 'Kennzahl' },
        { key: 'beschreibung', label: 'Beschreibung' },
      ]),
      'text/csv;charset=utf-8',
    );
  };
  const exportGoals = () => {
    const rows = liveGoals(data)
      .filter((g) => areaId === 'all' || g.areaId === areaId)
      .map((g) => {
        const p = goalProgress(g, data.activities);
        return {
          ziel: g.title,
          bereich: data.areas.find((a) => a.id === g.areaId)?.name ?? '',
          typ: g.type,
          status: g.status,
          aktuell: p.kind === 'ratio' ? Math.round(p.current * 100) / 100 : p.kind === 'binary' ? (p.done ? 'erledigt' : 'offen') : (p.current ?? ''),
          ziel_wert: p.kind === 'ratio' ? p.target : '',
          einheit: goalUnit(g),
          prozent: p.kind === 'ratio' ? p.percent : '',
          zieldatum: g.dueDate ?? '',
        };
      });
    download(
      `danish-os-ziele-${d}.csv`,
      toCSV(rows, [
        { key: 'ziel', label: 'Ziel' },
        { key: 'bereich', label: 'Lebensbereich' },
        { key: 'typ', label: 'Typ' },
        { key: 'status', label: 'Status' },
        { key: 'aktuell', label: 'Aktueller Wert' },
        { key: 'ziel_wert', label: 'Zielwert' },
        { key: 'einheit', label: 'Einheit' },
        { key: 'prozent', label: 'Fortschritt (%)' },
        { key: 'zieldatum', label: 'Zieldatum' },
      ]),
      'text/csv;charset=utf-8',
    );
  };

  return (
    <>
      <PageHeader
        title="Statistik"
        subtitle={`${fmtDate(from)} – ${fmtDate(to)} · alle Werte aus deinen erfassten Daten`}
        actions={
          <>
            <Segmented<Period>
              label="Zeitraum"
              value={period}
              onChange={setPeriod}
              options={[
                { value: 'week', label: 'Woche' },
                { value: 'month', label: 'Monat' },
                { value: 'weeks12', label: '12 Wo.' },
                { value: 'months12', label: '12 Mon.' },
              ]}
            />
            <select aria-label="Lebensbereich" className="input w-auto" value={areaId} onChange={(e) => setAreaId(e.target.value)}>
              <option value="all">Alle Bereiche</option>
              {data.areas.filter((a) => !a.deletedAt).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </>
        }
      />

      <section className="mb-6 grid grid-cols-2 gap-6 rounded-xl border border-line bg-surface p-5 md:grid-cols-4">
        <Stat label={`Zeit (${periodLabel})`} value={fmtHours(total)} hint={prevTotal || total ? `${delta >= 0 ? '+' : '−'}${fmtMinutes(Math.abs(delta))} ggü. Vorperiode` : undefined} />
        <Stat label="Aktive Tage" value={days} hint={`Serie: ${currentStreak(acts)} Tage`} />
        <Stat label="Ø pro aktivem Tag" value={days ? fmtMinutes(total / days) : '–'} />
        <Stat label="Einträge" value={inRange.length} />
      </section>

      {acts.length === 0 ? (
        <Empty>Noch keine Aktivitäten erfasst. Sobald du Zeit erfasst, erscheinen hier deine Auswertungen.</Empty>
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card title="Zeitverlauf" subtitle="Investierte Zeit nach Lebensbereich" className="lg:col-span-2">
            {total === 0 ? <Empty>Keine Daten in diesem Zeitraum.</Empty> : <StackedTimeBars data={series} areas={areas} height={260} />}
          </Card>
          <Card title="Zeitverteilung" subtitle={periodLabel}>
            {distribution.length === 0 ? <Empty>Keine Daten.</Empty> : <TimeDonut data={distribution} height={150} />}
          </Card>

          <Card title="Wochentrend" subtitle="Stunden pro Woche, letzte 12 Wochen" className="lg:col-span-2">
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={trend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid vertical={false} strokeDasharray="2 4" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} unit="h" />
                <Tooltip formatter={(v) => `${fmtNumber(Number(v), 1)} h`} />
                <ReferenceLine y={trendAvg} stroke="var(--faint)" strokeDasharray="4 3" label={{ value: 'Ø', fill: 'var(--muted)', fontSize: 10, position: 'right' }} />
                <Line isAnimationActive={false} type="monotone" dataKey="hours" name="Stunden" stroke="var(--ink)" strokeWidth={2} dot={{ r: 2.5 }} />
              </LineChart>
            </ResponsiveContainer>
          </Card>
          <Card title="Soll / Ist" subtitle="Aktuelle Woche, Wochenbudget je Bereich">
            {tva.length === 0 ? <Empty>Kein Wochenbudget definiert (Lebensbereiche → Bearbeiten).</Empty> : <TargetActualBars data={tva} />}
          </Card>

          <Card title="Regelmäßigkeit" subtitle="Aktive Tage, letzte 16 Wochen" className="lg:col-span-2">
            <div className="overflow-x-auto">
              <RegularityGrid grid={regularityGrid(acts, 16, d)} color={areaId !== 'all' ? areas[0]?.color : undefined} />
            </div>
          </Card>
          <Card title="Regelmäßigkeit je Bereich" subtitle="Anteil aktiver Tage (28 Tage)">
            <ul className="space-y-2.5">
              {activeAreas(areas)
                .map((a) => ({ a, rate: regularityRate(acts, 28, d, a.id), streak: currentStreak(acts, d, a.id) }))
                .filter((x) => x.rate > 0)
                .sort((x, y) => y.rate - x.rate)
                .map(({ a, rate, streak }) => (
                  <li key={a.id} className="flex items-center gap-2 text-sm">
                    <span className="h-2 w-2 rounded-full" style={{ background: a.color }} />
                    <span className="flex-1 truncate">{a.name}</span>
                    <span className="num text-xs text-faint">{streak > 0 ? `${streak} T Serie` : ''}</span>
                    <span className="num w-12 text-right font-medium">{Math.round(rate * 100)} %</span>
                  </li>
                ))}
            </ul>
          </Card>
        </div>
      )}

      <h2 className="mb-4 mt-10 text-lg font-semibold tracking-tight">Ziele</h2>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Fortschritt laufender Ziele" subtitle="Jedes Ziel in seiner eigenen Einheit">
          {goals.length === 0 ? (
            <Empty>Keine laufenden Ziele.</Empty>
          ) : (
            <ul className="space-y-4">
              {goals.map((g) => {
                const area = data.areas.find((a) => a.id === g.areaId);
                return (
                  <li key={g.id}>
                    <div className="mb-1 truncate text-sm">{g.title}</div>
                    <ProgressView progress={goalProgress(g, data.activities)} color={area?.color} compact />
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card
          title="Historische Zielentwicklung"
          action={
            historyGoals.length > 0 && (
              <select aria-label="Ziel wählen" className="input w-48 !py-1 text-xs" value={historyGoal?.id} onChange={(e) => setHistoryGoalId(e.target.value)}>
                {historyGoals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            )
          }
        >
          {!historyGoal ? (
            <Empty>Noch kein Ziel mit ausreichendem Verlauf. Verlauf entsteht durch verknüpfte Aktivitäten, Wertänderungen und erledigte Meilensteine.</Empty>
          ) : (
            <GoalHistoryChart
              points={goalHistory(historyGoal, data.activities)}
              unit={goalUnit(historyGoal)}
              target={historyGoal.type === 'habit' ? historyGoal.targetValue : goalTarget(historyGoal)}
              color={data.areas.find((a) => a.id === historyGoal.areaId)?.color}
              height={240}
            />
          )}
        </Card>
      </div>

      {metrics.length > 0 && (
        <>
          <h2 className="mb-4 mt-10 text-lg font-semibold tracking-tight">Eigene Kennzahlen</h2>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {metrics.map(({ a, m }) => {
              const s = metricSeries(m, data.activities, m.period === 'week' ? 8 : 6, d);
              return (
                <Card key={m.id} title={m.name} subtitle={`${a.name} · ${m.unit} · ${m.period === 'week' ? 'pro Woche' : 'pro Monat'}`}>
                  {s.every((x) => x.value == null) ? <Empty>Noch keine Werte erfasst.</Empty> : <MetricChart data={s} unit={m.unit} target={m.target} color={a.color} />}
                </Card>
              );
            })}
          </div>
        </>
      )}

      <Card title="CSV-Export" subtitle="Semikolon-getrennt, für Excel/Numbers" className="mt-10">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={exportTime} disabled={!acts.length}>
            <Download size={14} /> Zeit nach Bereich ({periodLabel})
          </Button>
          <Button size="sm" onClick={exportActivities} disabled={!inRange.length}>
            <Download size={14} /> Aktivitäten ({periodLabel})
          </Button>
          <Button size="sm" onClick={exportGoals} disabled={!liveGoals(data).length}>
            <Download size={14} /> Zielfortschritt
          </Button>
        </div>
      </Card>
    </>
  );
}
