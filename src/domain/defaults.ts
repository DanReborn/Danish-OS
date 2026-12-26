import type { GoalStatus, GoalType, MetricAggregation, Priority, WidgetConfig, WidgetType } from './types';

/**
 * Vorschläge für die Ersteinrichtung. Das sind reine Startdaten:
 * Nach der Übernahme liegen die Bereiche vollständig in der Datenbank und
 * können beliebig umbenannt, umgefärbt, sortiert, archiviert oder gelöscht werden.
 */
export const SUGGESTED_AREAS: { name: string; color: string; icon: string }[] = [
  { name: 'Karriere', color: '#3b5b7a', icon: 'briefcase' },
  { name: 'Studium', color: '#5a6f8f', icon: 'graduation-cap' },
  { name: 'Forschung', color: '#4f7a74', icon: 'flask' },
  { name: 'Beruf', color: '#6b7280', icon: 'building' },
  { name: 'Gesundheit und Sport', color: '#5f8a5a', icon: 'heart' },
  { name: 'Finanzen', color: '#8a7a4f', icon: 'wallet' },
  { name: 'Persönliche Entwicklung', color: '#7a5f8a', icon: 'sprout' },
  { name: 'Zuhause und Eigentum', color: '#8a6a55', icon: 'home' },
  { name: 'Führerschein', color: '#9a4a4a', icon: 'car' },
  { name: 'Politik und Engagement', color: '#4a6a9a', icon: 'landmark' },
];

/** Dezente, gut unterscheidbare Palette für Bereiche. */
export const AREA_COLORS = [
  '#3b5b7a', '#5a6f8f', '#4f7a74', '#6b7280', '#5f8a5a', '#8a7a4f',
  '#7a5f8a', '#8a6a55', '#9a4a4a', '#4a6a9a', '#2f6f6f', '#a0522d',
];

export const WIDGET_LABELS: Record<WidgetType, { title: string; description: string }> = {
  quickAdd: { title: 'Schnellerfassung', description: 'Aktivität erfassen oder Timer starten' },
  priorities: { title: 'Tagesprioritäten', description: 'Maximal drei Prioritäten für heute' },
  areas: { title: 'Lebensbereiche', description: 'Alle aktiven Bereiche mit Wochenzeit' },
  goals: { title: 'Zielfortschritt', description: 'Fortschritt aktiver Ziele' },
  deadlines: { title: 'Fristen & Meilensteine', description: 'Anstehende Termine der nächsten 30 Tage' },
  weekActivity: { title: 'Aktivität dieser Woche', description: 'Erfasste Zeit pro Tag' },
  timeByArea: { title: 'Zeitverteilung', description: 'Zeit nach Lebensbereich (diese Woche)' },
  targetVsActual: { title: 'Soll / Ist', description: 'Wochenbudget je Bereich vs. erfasste Zeit' },
  regularity: { title: 'Regelmäßigkeit', description: 'Aktive Tage der letzten 12 Wochen' },
  metrics: { title: 'Eigene Kennzahlen', description: 'Kennzahlen, die du auf dem Dashboard anzeigen lässt' },
};

export const DEFAULT_WIDGETS: WidgetConfig[] = [
  { type: 'quickAdd', visible: true },
  { type: 'priorities', visible: true },
  { type: 'areas', visible: true },
  { type: 'goals', visible: true },
  { type: 'deadlines', visible: true },
  { type: 'weekActivity', visible: true },
  { type: 'timeByArea', visible: false },
  { type: 'targetVsActual', visible: false },
  { type: 'regularity', visible: false },
  { type: 'metrics', visible: true },
];

export const GOAL_TYPE_LABELS: Record<GoalType, { label: string; hint: string }> = {
  quantitative: { label: 'Quantitativ', hint: 'z. B. 20 Case Studies – Menge aus Aktivitäten zählt automatisch mit' },
  time: { label: 'Zeitbasiert', hint: 'z. B. 40 Stunden Prüfungsvorbereitung – erfasste Zeit zählt automatisch' },
  percentage: { label: 'Prozentual', hint: 'Fortschritt in Prozent (0–100) selbst einschätzen' },
  binary: { label: 'Ja / Nein', hint: 'z. B. Bewerbung abschicken – erledigt oder nicht' },
  habit: { label: 'Gewohnheit', hint: 'Wiederkehrend: Zielwert = Tage pro Woche' },
  milestones: { label: 'Meilensteine', hint: 'Fortschritt = erledigte Meilensteine' },
  open: { label: 'Ohne Zielwert', hint: 'Ohne messbaren Zielwert – es wird keine Prozentzahl angezeigt' },
};

export const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  planned: 'Geplant',
  active: 'Aktiv',
  paused: 'Pausiert',
  done: 'Erreicht',
  cancelled: 'Verworfen',
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  high: 'Hoch',
  medium: 'Mittel',
  low: 'Niedrig',
};

export const AGGREGATION_LABELS: Record<MetricAggregation, string> = {
  sum: 'Summe',
  avg: 'Durchschnitt',
  last: 'Letzter Wert',
};

export const MAX_DAILY_PRIORITIES = 3;
export const MAX_WEEK_PRIORITIES = 5;
