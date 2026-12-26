import type { ISODate } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

/** Lokales Datum als ISODate (keine UTC-Verschiebung). */
export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISODate(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function today(): ISODate {
  return toISODate(new Date());
}

export function addDays(date: ISODate, days: number): ISODate {
  const d = parseISODate(date);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** Montag der Woche (ISO-Woche, Wochenbeginn Montag). */
export function startOfWeek(date: ISODate): ISODate {
  const d = parseISODate(date);
  const dow = (d.getDay() + 6) % 7; // 0 = Montag
  d.setDate(d.getDate() - dow);
  return toISODate(d);
}

export function endOfWeek(date: ISODate): ISODate {
  return addDays(startOfWeek(date), 6);
}

export function startOfMonth(date: ISODate): ISODate {
  return date.slice(0, 8) + '01';
}

export function endOfMonth(date: ISODate): ISODate {
  const d = parseISODate(startOfMonth(date));
  d.setMonth(d.getMonth() + 1);
  d.setDate(0);
  return toISODate(d);
}

export function addMonths(date: ISODate, months: number): ISODate {
  const d = parseISODate(startOfMonth(date));
  d.setMonth(d.getMonth() + months);
  return toISODate(d);
}

export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / 86_400_000);
}

export function inRange(date: ISODate, from: ISODate, to: ISODate): boolean {
  return date >= from && date <= to;
}

/** ISO-Kalenderwoche */
export function isoWeek(date: ISODate): number {
  const d = parseISODate(date);
  const target = new Date(d.valueOf());
  const dayNr = (d.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  const diff = (target.getTime() - firstThursday.getTime()) / 86_400_000;
  return 1 + Math.round((diff - 3 + ((firstThursday.getDay() + 6) % 7)) / 7);
}

const dateFmt = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' });
const weekdayFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short' });
const longFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const monthFmt = new Intl.DateTimeFormat('de-DE', { month: 'short', year: '2-digit' });

export const fmtDate = (d: ISODate) => dateFmt.format(parseISODate(d));
export const fmtShort = (d: ISODate) => shortFmt.format(parseISODate(d));
export const fmtWeekday = (d: ISODate) => weekdayFmt.format(parseISODate(d));
export const fmtLong = (d: ISODate) => longFmt.format(parseISODate(d));
export const fmtMonth = (d: ISODate) => monthFmt.format(parseISODate(d));

export function fmtMinutes(min: number): string {
  const m = Math.round(min);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  if (r === 0) return `${h} h`;
  return `${h} h ${r} min`;
}

export const fmtHours = (min: number) =>
  `${(min / 60).toLocaleString('de-DE', { maximumFractionDigits: 1 })} h`;

export const fmtNumber = (n: number, digits = 1) =>
  n.toLocaleString('de-DE', { maximumFractionDigits: digits });
