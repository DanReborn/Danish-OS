import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fmtDate, fmtHours, fmtMinutes, fmtNumber, fmtShort, fmtWeekday } from '../../domain/dates';
import type { HistoryPoint } from '../../domain/progress';
import type { AreaMinutes, RegularityCell, TargetActual } from '../../domain/stats';
import type { Area } from '../../domain/types';

const hoursTick = (v: number) => `${fmtNumber(v / 60, 1)}h`;
const tooltipMinutes = (v: unknown) => fmtMinutes(Number(v));

/** Gestapelte Balken: Zeit (Minuten) je Periode und Bereich. */
export function StackedTimeBars({
  data,
  areas,
  xKey = 'label',
  height = 240,
}: {
  data: Record<string, unknown>[];
  areas: Area[];
  xKey?: string;
  height?: number;
}) {
  const used = areas.filter((a) => data.some((d) => Number(d[a.id] ?? 0) > 0));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="2 4" />
        <XAxis dataKey={xKey} tickLine={false} axisLine={false} />
        <YAxis tickFormatter={hoursTick} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip formatter={tooltipMinutes} cursor={{ fill: 'var(--surface-2)' }} />
        {used.length > 1 && <Legend iconType="circle" iconSize={8} />}
        {used.map((a, i) => (
          <Bar
            isAnimationActive={false}
            key={a.id}
            dataKey={a.id}
            name={a.name}
            stackId="t"
            fill={a.color}
            radius={i === used.length - 1 ? [3, 3, 0, 0] : 0}
            maxBarSize={36}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Ringdiagramm der Zeitverteilung nach Lebensbereich. */
export function TimeDonut({ data, height = 200 }: { data: AreaMinutes[]; height?: number }) {
  const total = data.reduce((s, d) => s + d.minutes, 0);
  return (
    <div className="@container">
    <div className="flex flex-col items-center gap-4 @md:flex-row">
      <div className="relative shrink-0" style={{ width: height, height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie isAnimationActive={false} data={data} dataKey="minutes" nameKey="name" innerRadius="68%" outerRadius="100%" paddingAngle={1} stroke="none">
              {data.map((d) => (
                <Cell key={d.areaId} fill={d.color} />
              ))}
            </Pie>
            <Tooltip formatter={tooltipMinutes} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="num text-lg font-semibold">{fmtHours(total)}</span>
          <span className="text-[11px] text-muted">gesamt</span>
        </div>
      </div>
      <ul className="w-full flex-1 space-y-1.5 text-sm">
        {data.map((d) => (
          <li key={d.areaId} className="flex items-center gap-2">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: d.color }} />
            <span className="flex-1 truncate">{d.name}</span>
            <span className="num text-muted">{fmtMinutes(d.minutes)}</span>
            <span className="num w-10 text-right text-xs text-faint">{Math.round((d.minutes / total) * 100)} %</span>
          </li>
        ))}
      </ul>
    </div>
    </div>
  );
}

/** Soll-Ist: horizontale Balken je Bereich, Soll als Markierung. Alles in Minuten. */
export function TargetActualBars({ data }: { data: TargetActual[] }) {
  return (
    <ul className="space-y-3">
      {data.map((d) => {
        const max = Math.max(d.target, d.actual);
        const ratio = d.actual / d.target;
        return (
          <li key={d.areaId}>
            <div className="mb-1 flex items-baseline justify-between text-sm">
              <span className="truncate">{d.name}</span>
              <span className="num text-xs text-muted">
                {fmtHours(d.actual)} / {fmtHours(d.target)} · <span className="font-semibold text-ink">{Math.round(ratio * 100)} %</span>
              </span>
            </div>
            <div className="relative h-2 rounded-full bg-track" aria-hidden>
              <div className="h-full rounded-full" style={{ width: `${(d.actual / max) * 100}%`, background: d.color }} />
              <div className="absolute -top-1 h-4 w-0.5 bg-accent" style={{ left: `calc(${(d.target / max) * 100}% - 1px)` }} title="Soll" />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Regelmäßigkeit: Kalender-Raster (Wochen × Wochentage). */
export function RegularityGrid({ grid, color = 'var(--ink)' }: { grid: RegularityCell[][]; color?: string }) {
  const max = Math.max(1, ...grid.flat().map((c) => c.minutes));
  const days = grid[0]?.map((c) => fmtWeekday(c.date)) ?? [];
  return (
    <div className="flex gap-1" role="img" aria-label="Aktive Tage der letzten Wochen">
      <div className="mr-1 flex flex-col gap-1 text-[10px] leading-[14px] text-faint">
        {days.map((d, i) => (
          <span key={i} className={i % 2 ? 'invisible' : ''}>
            {d}
          </span>
        ))}
      </div>
      {grid.map((col, i) => (
        <div key={i} className="flex flex-col gap-1">
          {col.map((c) => (
            <span
              key={c.date}
              title={`${fmtDate(c.date)}: ${c.minutes ? fmtMinutes(c.minutes) : c.future ? '' : 'keine Aktivität'}`}
              className="block h-3.5 w-3.5 rounded-[3px]"
              style={{
                background: c.future
                  ? 'transparent'
                  : c.minutes
                    ? `color-mix(in srgb, ${color} ${Math.round(25 + (c.minutes / max) * 75)}%, transparent)`
                    : 'var(--track)',
              }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Linien-/Balkenverlauf einer Kennzahl in ihrer eigenen Einheit. */
export function MetricChart({
  data,
  unit,
  target,
  color = 'var(--ink)',
  height = 180,
}: {
  data: { label: string; value: number | null }[];
  unit: string;
  target?: number | null;
  color?: string;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 4, right: 4, left: -12, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="2 4" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} />
        <YAxis tickLine={false} axisLine={false} />
        <Tooltip formatter={(v) => (v == null ? 'keine Daten' : `${fmtNumber(Number(v), 2)} ${unit}`)} cursor={{ fill: 'var(--surface-2)' }} />
        {target != null && <ReferenceLine y={target} stroke="var(--accent)" strokeDasharray="4 3" label={{ value: 'Soll', fill: 'var(--accent)', fontSize: 10, position: 'right' }} />}
        <Bar isAnimationActive={false} dataKey="value" name={unit} fill={color} radius={[3, 3, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Historische Zielentwicklung als Linie, optional mit Zielwert-Linie. */
export function GoalHistoryChart({
  points,
  unit,
  target,
  color = 'var(--ink)',
  height = 200,
  dateFormat = fmtShort,
}: {
  points: HistoryPoint[];
  unit: string;
  target?: number | null;
  color?: string;
  height?: number;
  dateFormat?: (d: string) => string;
}) {
  const data = points.map((p) => ({ ...p, label: dateFormat(p.date) }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="2 4" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} />
        <YAxis tickLine={false} axisLine={false} domain={[0, (max: number) => Math.max(max, target ?? 0)]} />
        <Tooltip formatter={(v) => `${fmtNumber(Number(v), 2)} ${unit}`} />
        {target != null && <ReferenceLine y={target} stroke="var(--accent)" strokeDasharray="4 3" label={{ value: 'Ziel', fill: 'var(--accent)', fontSize: 10, position: 'right' }} />}
        <Line isAnimationActive={false} type="monotone" dataKey="value" name={unit} stroke={color} strokeWidth={2} dot={{ r: 2.5 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}
