/**
 * Datenmodell von Danish OS.
 * Reine Typen ohne Logik – Geschäftslogik liegt in den übrigen domain-Modulen,
 * Persistenz in src/data, Darstellung in src/ui.
 */

export type ID = string;
/** ISO-Datum ohne Uhrzeit, z. B. "2026-12-26" */
export type ISODate = string;
/** ISO-Zeitstempel, z. B. "2026-12-26T18:00:00.000Z" */
export type ISODateTime = string;

/** Gemeinsame Felder für archivierbare / löschbare Einträge. */
export interface Lifecycle {
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  /** Archiviert: ausgeblendet, aber vollständig erhalten. */
  archived: boolean;
  /** Soft-Delete: liegt im Papierkorb, bis endgültig gelöscht oder wiederhergestellt. */
  deletedAt?: ISODateTime | null;
}

export type MetricAggregation = 'sum' | 'avg' | 'last';
export type MetricPeriod = 'week' | 'month';

/** Individuelle Kennzahl eines Lebensbereichs (z. B. "Gelesene Seiten", "Sparrate"). */
export interface MetricDef {
  id: ID;
  name: string;
  unit: string;
  aggregation: MetricAggregation;
  period: MetricPeriod;
  /** Optionaler Sollwert pro Periode – ermöglicht Soll-Ist-Vergleich. */
  target?: number | null;
  showOnDashboard: boolean;
}

export interface Area extends Lifecycle {
  id: ID;
  name: string;
  color: string;
  icon: string;
  order: number;
  /** Optionales Zeitbudget pro Woche in Minuten (Soll für Soll-Ist-Vergleich). */
  weeklyTargetMinutes?: number | null;
  metrics: MetricDef[];
}

export type GoalType =
  | 'quantitative'
  | 'time'
  | 'percentage'
  | 'binary'
  | 'habit'
  | 'milestones'
  | 'open';

export type GoalStatus = 'planned' | 'active' | 'paused' | 'done' | 'cancelled';
export type Priority = 'high' | 'medium' | 'low';

export interface Milestone {
  id: ID;
  title: string;
  dueDate?: ISODate | null;
  doneAt?: ISODateTime | null;
}

/** Protokoll manueller Wertänderungen – Basis der historischen Zielentwicklung. */
export interface ValueLogEntry {
  date: ISODate;
  value: number;
}

export interface Goal extends Lifecycle {
  id: ID;
  areaId: ID;
  title: string;
  description: string;
  type: GoalType;
  status: GoalStatus;
  priority: Priority;
  startDate: ISODate;
  dueDate?: ISODate | null;
  /** Zielwert. Bei 'time' in Stunden, bei 'percentage' 100, bei 'habit' = Tage pro Woche. */
  targetValue?: number | null;
  /** Manuell gepflegter Wert (wird bei quantitativen/zeitbasierten Zielen um Aktivitäten ergänzt). */
  currentValue: number;
  unit: string;
  milestones: Milestone[];
  valueLog: ValueLogEntry[];
  /** Für binäre Ziele: erledigt-Zeitpunkt */
  completedAt?: ISODateTime | null;
}

export interface Activity extends Lifecycle {
  id: ID;
  date: ISODate;
  areaId: ID;
  goalId?: ID | null;
  durationMinutes: number;
  note: string;
  /** Optionale Leistung / Menge (z. B. 3 Case Studies). Einheit ergibt sich aus Ziel bzw. Kennzahl. */
  quantity?: number | null;
  /** Optional: Menge zählt auf diese Bereichs-Kennzahl. */
  metricId?: ID | null;
}

export type JournalKind = 'daily' | 'weekly' | 'note';

export interface JournalEntry extends Lifecycle {
  id: ID;
  date: ISODate;
  kind: JournalKind;
  title: string;
  text: string;
  /** Stimmung 1–5, optional */
  mood?: number | null;
  goalIds: ID[];
}

export interface DailyPriority {
  id: ID;
  date: ISODate;
  text: string;
  done: boolean;
  goalId?: ID | null;
  updatedAt?: ISODateTime;
}

export interface WeekPriority {
  id: ID;
  text: string;
  done: boolean;
  goalId?: ID | null;
}

/** Plan / Review einer Kalenderwoche. id = Montag der Woche (ISODate). */
export interface WeekPlan {
  id: ISODate;
  priorities: WeekPriority[];
  reflection: string;
  updatedAt: ISODateTime;
}

export type WidgetType =
  | 'quickAdd'
  | 'priorities'
  | 'areas'
  | 'goals'
  | 'deadlines'
  | 'weekActivity'
  | 'timeByArea'
  | 'targetVsActual'
  | 'regularity'
  | 'metrics';

export interface WidgetConfig {
  type: WidgetType;
  visible: boolean;
}

export interface RunningTimer {
  startedAt: ISODateTime;
  areaId: ID;
  goalId?: ID | null;
  note: string;
}

export type ThemePreference = 'system' | 'light' | 'dark';

export interface Settings {
  id: 'settings';
  theme: ThemePreference;
  widgets: WidgetConfig[];
  onboarded: boolean;
  timer?: RunningTimer | null;
  /** Synchronisation ist vorbereitet, aber ausdrücklich deaktiviert, bis der Nutzer sie aktiviert. */
  sync: { enabled: false; provider: null } | { enabled: true; provider: string };
}

/** Vollständiger Datenbestand – Format für Backups und künftige Synchronisation. */
export interface DataSnapshot {
  areas: Area[];
  goals: Goal[];
  activities: Activity[];
  journal: JournalEntry[];
  dailyPriorities: DailyPriority[];
  weekPlans: WeekPlan[];
  settings: Settings;
}

export interface BackupFile {
  app: 'danish-os';
  schemaVersion: number;
  exportedAt: ISODateTime;
  data: DataSnapshot;
}

/**
 * Erweiterungspunkt für eine spätere KI-gestützte Reflexionsanalyse.
 * In Version 1 gibt es bewusst keine Implementierung – private Daten verlassen das Gerät nicht.
 */
export interface ReflectionAnalyzer {
  readonly id: string;
  readonly runsLocally: boolean;
  analyze(entries: JournalEntry[], goals: Goal[]): Promise<{ summary: string; themes: string[] }>;
}

/** Markiert einen endgültig gelöschten Eintrag, damit die Löschung auf alle Geräte übertragen wird. */
export interface Tombstone {
  id: ID;
  at: ISODateTime;
}

/** Synchronisierte Daten: alles außer gerätespezifischen Einstellungen (Theme, Widgets, Timer). */
export type SyncData = Omit<DataSnapshot, 'settings'>;

/** Inhalt der Sync-Datei beim Cloud-Anbieter. */
export interface SyncDoc {
  app: 'danish-os-sync';
  schemaVersion: number;
  updatedAt: ISODateTime;
  data: SyncData;
  tombstones: Tombstone[];
}
