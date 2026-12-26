import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  fmtMonth,
  fmtShort,
  isoWeek,
  startOfMonth,
  startOfWeek,
  today,
} from './dates';
import type { Activity, Area, ISODate, MetricDef } from './types';

/**
 * Statistik-Engine: rein funktional, arbeitet ausschließlich auf erfassten Daten.
 * Zeit (Minuten) und Mengen/Kennzahlen werden nie in einer gemeinsamen Kennzahl vermischt.
 */

const alive = (a: Activity) => !a.deletedAt;

export function activitiesInRange(activities: Activity[], from: ISODate, to: ISODate): Activity[] {
  return activities.filter((a) => alive(a) && a.date >= from && a.date <= to);
}

export function totalMinutes(activities: Activity[]): number {
  return activities.reduce((s, a) => s + a.durationMinutes, 0);
}

export interface AreaMinutes {
  areaId: string;
  name: string;
  color: string;
  minutes: number;
}

export function minutesByArea(activities: Activity[], areas: Area[], from: ISODate, to: ISODate): AreaMinutes[] {
  const inR = activitiesInRange(activities, from, to);
  return areas
    .map((ar) => ({
      areaId: ar.id,
      name: ar.name,
      color: ar.color,
      minutes: totalMinutes(inR.filter((a) => a.areaId === ar.id)),
    }))
    .filter((x) => x.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);
}

export interface DayPoint {
  date: ISODate;
  label: string;
  minutes: number;
  [areaId: string]: number | string;
}

export function dailySeries(activities: Activity[], areas: Area[], from: ISODate, to: ISODate): DayPoint[] {
  const out: DayPoint[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const dayActs = activitiesInRange(activities, d, d);
    const point: DayPoint = { date: d, label: fmtShort(d), minutes: totalMinutes(dayActs) };
    areas.forEach((ar) => {
      point[ar.id] = totalMinutes(dayActs.filter((a) => a.areaId === ar.id));
    });
    out.push(point);
  }
  return out;
}

export interface PeriodPoint {
  start: ISODate;
  end: ISODate;
  label: string;
  minutes: number;
  [areaId: string]: number | string;
}

export function weeklySeries(activities: Activity[], areas: Area[], weeks: number, refDate: ISODate = today()): PeriodPoint[] {
  const out: PeriodPoint[] = [];
  const current = startOfWeek(refDate);
  for (let i = weeks - 1; i >= 0; i--) {
    const start = addDays(current, -7 * i);
    const end = endOfWeek(start);
    out.push(periodPoint(activities, areas, start, end, `KW ${isoWeek(start)}`));
  }
  return out;
}

export function monthlySeries(activities: Activity[], areas: Area[], months: number, refDate: ISODate = today()): PeriodPoint[] {
  const out: PeriodPoint[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const start = addMonths(startOfMonth(refDate), -i);
    out.push(periodPoint(activities, areas, start, endOfMonth(start), fmtMonth(start)));
  }
  return out;
}

function periodPoint(activities: Activity[], areas: Area[], start: ISODate, end: ISODate, label: string): PeriodPoint {
  const acts = activitiesInRange(activities, start, end);
  const p: PeriodPoint = { start, end, label, minutes: totalMinutes(acts) };
  areas.forEach((ar) => {
    p[ar.id] = totalMinutes(acts.filter((a) => a.areaId === ar.id));
  });
  return p;
}

export interface TargetActual {
  areaId: string;
  name: string;
  color: string;
  target: number;
  actual: number;
}

/** Soll-Ist: nur Bereiche mit definiertem Wochenbudget. Beide Werte in Minuten. */
export function targetVsActual(areas: Area[], activities: Activity[], refDate: ISODate = today()): TargetActual[] {
  const from = startOfWeek(refDate);
  const to = endOfWeek(refDate);
  const acts = activitiesInRange(activities, from, to);
  return areas
    .filter((a) => a.weeklyTargetMinutes && a.weeklyTargetMinutes > 0)
    .map((ar) => ({
      areaId: ar.id,
      name: ar.name,
      color: ar.color,
      target: ar.weeklyTargetMinutes!,
      actual: totalMinutes(acts.filter((a) => a.areaId === ar.id)),
    }));
}

export function activeDays(activities: Activity[], from: ISODate, to: ISODate, areaId?: string): Set<ISODate> {
  return new Set(
    activitiesInRange(activities, from, to)
      .filter((a) => !areaId || a.areaId === areaId)
      .map((a) => a.date),
  );
}

/** Aufeinanderfolgende aktive Tage bis heute (heute darf noch offen sein). */
export function currentStreak(activities: Activity[], refDate: ISODate = today(), areaId?: string): number {
  const days = activeDays(activities, '0000-01-01', refDate, areaId);
  let d = days.has(refDate) ? refDate : addDays(refDate, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export interface RegularityCell {
  date: ISODate;
  minutes: number;
  future: boolean;
}

/** Raster der letzten n Wochen (Spalten = Wochen, Zeilen = Wochentage Mo–So). */
export function regularityGrid(activities: Activity[], weeks: number, refDate: ISODate = today(), areaId?: string): RegularityCell[][] {
  const start = addDays(startOfWeek(refDate), -7 * (weeks - 1));
  const cols: RegularityCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: RegularityCell[] = [];
    for (let d = 0; d < 7; d++) {
      const date = addDays(start, w * 7 + d);
      const acts = activitiesInRange(activities, date, date).filter((a) => !areaId || a.areaId === areaId);
      col.push({ date, minutes: totalMinutes(acts), future: date > refDate });
    }
    cols.push(col);
  }
  return cols;
}

/** Anteil aktiver Tage in den letzten n Tagen (0..1). */
export function regularityRate(activities: Activity[], days: number, refDate: ISODate = today(), areaId?: string): number {
  const from = addDays(refDate, -(days - 1));
  return activeDays(activities, from, refDate, areaId).size / days;
}

// ---------- Individuelle Kennzahlen ----------

export function metricPeriodRange(metric: MetricDef, refDate: ISODate): [ISODate, ISODate] {
  return metric.period === 'week'
    ? [startOfWeek(refDate), endOfWeek(refDate)]
    : [startOfMonth(refDate), endOfMonth(refDate)];
}

/** Wert einer Kennzahl in der Periode von refDate. null = keine Daten erfasst. */
export function metricValue(metric: MetricDef, activities: Activity[], refDate: ISODate = today()): number | null {
  const [from, to] = metricPeriodRange(metric, refDate);
  const vals = activitiesInRange(activities, from, to)
    .filter((a) => a.metricId === metric.id && a.quantity != null)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    .map((a) => a.quantity as number);
  if (vals.length === 0) return null;
  switch (metric.aggregation) {
    case 'sum':
      return vals.reduce((s, v) => s + v, 0);
    case 'avg':
      return vals.reduce((s, v) => s + v, 0) / vals.length;
    case 'last':
      return vals[vals.length - 1];
  }
}

export function metricSeries(metric: MetricDef, activities: Activity[], periods: number, refDate: ISODate = today()) {
  const out: { label: string; start: ISODate; value: number | null; target: number | null }[] = [];
  for (let i = periods - 1; i >= 0; i--) {
    const ref = metric.period === 'week' ? addDays(startOfWeek(refDate), -7 * i) : addMonths(refDate, -i);
    const [start] = metricPeriodRange(metric, ref);
    out.push({
      label: metric.period === 'week' ? `KW ${isoWeek(start)}` : fmtMonth(start),
      start,
      value: metricValue(metric, activities, ref),
      target: metric.target ?? null,
    });
  }
  return out;
}

// ---------- Wochenvergleich ----------

export interface AreaDelta {
  areaId: string;
  name: string;
  color: string;
  current: number;
  previous: number;
  delta: number;
}

export function weekComparison(activities: Activity[], areas: Area[], weekStart: ISODate) {
  const prevStart = addDays(weekStart, -7);
  const cur = activitiesInRange(activities, weekStart, endOfWeek(weekStart));
  const prev = activitiesInRange(activities, prevStart, endOfWeek(prevStart));
  const perArea: AreaDelta[] = areas
    .map((ar) => {
      const c = totalMinutes(cur.filter((a) => a.areaId === ar.id));
      const p = totalMinutes(prev.filter((a) => a.areaId === ar.id));
      return { areaId: ar.id, name: ar.name, color: ar.color, current: c, previous: p, delta: c - p };
    })
    .filter((x) => x.current > 0 || x.previous > 0);
  return {
    current: totalMinutes(cur),
    previous: totalMinutes(prev),
    activeDaysCurrent: new Set(cur.map((a) => a.date)).size,
    activeDaysPrevious: new Set(prev.map((a) => a.date)).size,
    perArea,
  };
}

// ---------- CSV ----------

export function toCSV(rows: Record<string, string | number | null | undefined>[], columns: { key: string; label: string }[]): string {
  const esc = (v: unknown) => {
    const s = v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v);
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // Semikolon + Dezimalkomma: öffnet sich korrekt in deutschem Excel/Numbers.
  const head = columns.map((c) => esc(c.label)).join(';');
  const body = rows.map((r) => columns.map((c) => esc(r[c.key])).join(';'));
  return [head, ...body].join('\n');
}
