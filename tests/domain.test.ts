import { describe, expect, it } from 'vitest';
import { newActivity, newArea, newGoal } from '../src/domain/factories';
import { goalHistory, goalProgress, upcomingDeadlines } from '../src/domain/progress';
import { withValueLog } from '../src/domain/selectors';
import {
  currentStreak,
  metricValue,
  minutesByArea,
  targetVsActual,
  toCSV,
  weekComparison,
} from '../src/domain/stats';
import { buildWeeklyReview, searchJournal } from '../src/domain/review';
import { defaultSettings, newJournalEntry } from '../src/domain/factories';
import type { MetricDef } from '../src/domain/types';

const area = newArea({ name: 'Studium' });
const REF = '2026-12-23'; // Mittwoch, KW 52

describe('Zielfortschritt je Zieltyp', () => {
  it('quantitativ: manueller Wert + Mengen aus Aktivitäten', () => {
    const g = newGoal({ areaId: area.id, title: 'Case Studies', type: 'quantitative', targetValue: 20, currentValue: 2, unit: 'Case Studies' });
    const acts = [
      newActivity({ areaId: area.id, goalId: g.id, quantity: 3, durationMinutes: 60 }),
      newActivity({ areaId: area.id, goalId: g.id, quantity: 5, durationMinutes: 60, deletedAt: '2026-01-01' }),
    ];
    const p = goalProgress(g, acts, REF);
    expect(p).toMatchObject({ kind: 'ratio', current: 5, target: 20, percent: 25, unit: 'Case Studies' });
  });

  it('zeitbasiert: Stunden aus erfasster Dauer', () => {
    const g = newGoal({ areaId: area.id, title: 'Prüfung', type: 'time', targetValue: 40 });
    const acts = [newActivity({ areaId: area.id, goalId: g.id, durationMinutes: 600 })];
    expect(goalProgress(g, acts, REF)).toMatchObject({ kind: 'ratio', current: 10, target: 40, percent: 25, unit: 'h' });
  });

  it('prozentual', () => {
    const g = newGoal({ areaId: area.id, title: 'Thesis', type: 'percentage', currentValue: 60 });
    expect(goalProgress(g, [], REF)).toMatchObject({ kind: 'ratio', percent: 60 });
  });

  it('binär: keine Prozentzahl, nur erledigt/offen', () => {
    const g = newGoal({ areaId: area.id, title: 'Bewerbung', type: 'binary' });
    expect(goalProgress(g, [], REF)).toEqual({ kind: 'binary', done: false });
    expect(goalProgress({ ...g, completedAt: '2026-12-20T10:00:00Z' }, [], REF)).toEqual({ kind: 'binary', done: true });
  });

  it('Gewohnheit: distinkte Tage in der Woche', () => {
    const g = newGoal({ areaId: area.id, title: 'Sport', type: 'habit', targetValue: 4 });
    const acts = ['2026-12-21', '2026-12-21', '2026-12-22', '2026-12-14'].map((date) =>
      newActivity({ areaId: area.id, goalId: g.id, date }),
    );
    expect(goalProgress(g, acts, REF)).toMatchObject({ kind: 'ratio', current: 2, target: 4, percent: 50 });
  });

  it('Meilensteine: erledigte / alle', () => {
    const g = newGoal({
      areaId: area.id,
      title: 'Führerschein',
      type: 'milestones',
      milestones: [
        { id: 'a', title: 'Theorie', doneAt: '2026-12-01T00:00:00Z' },
        { id: 'b', title: 'Praxis', doneAt: null },
      ],
    });
    expect(goalProgress(g, [], REF)).toMatchObject({ kind: 'ratio', current: 1, target: 2, percent: 50 });
  });

  it('ohne messbaren Zielwert: keine künstliche Prozentzahl', () => {
    const open = newGoal({ areaId: area.id, title: 'Netzwerk pflegen', type: 'open' });
    const noTarget = newGoal({ areaId: area.id, title: 'Lesen', type: 'quantitative', targetValue: null, unit: 'Bücher', currentValue: 3 });
    expect(goalProgress(open, [], REF).kind).toBe('none');
    expect(goalProgress(noTarget, [], REF)).toMatchObject({ kind: 'none', current: 3 });
  });

  it('Über 100 % wird angezeigt, Balken aber gekappt', () => {
    const g = newGoal({ areaId: area.id, title: 'x', type: 'quantitative', targetValue: 2, currentValue: 3 });
    expect(goalProgress(g, [], REF)).toMatchObject({ percent: 150, ratio: 1 });
  });
});

describe('Historische Zielentwicklung', () => {
  it('kumuliert manuelle Werte und Aktivitäten chronologisch', () => {
    const g = newGoal({
      areaId: area.id,
      title: 'Case Studies',
      type: 'quantitative',
      targetValue: 20,
      valueLog: [{ date: '2026-12-01', value: 2 }],
      currentValue: 2,
    });
    const acts = [
      newActivity({ areaId: area.id, goalId: g.id, date: '2026-12-05', quantity: 3 }),
      newActivity({ areaId: area.id, goalId: g.id, date: '2026-12-10', quantity: 1 }),
    ];
    expect(goalHistory(g, acts, REF)).toEqual([
      { date: '2026-12-01', value: 2 },
      { date: '2026-12-05', value: 5 },
      { date: '2026-12-10', value: 6 },
    ]);
  });

  it('withValueLog protokolliert nur Änderungen, einmal pro Tag', () => {
    const g = newGoal({ areaId: area.id, title: 'x', currentValue: 1 });
    const a = withValueLog(undefined, g, '2026-12-01');
    expect(a.valueLog).toEqual([{ date: '2026-12-01', value: 1 }]);
    expect(withValueLog(a, { ...a, title: 'y' }, '2026-12-02').valueLog).toHaveLength(1);
    const b = withValueLog(a, { ...a, currentValue: 4 }, '2026-12-01');
    expect(b.valueLog).toEqual([{ date: '2026-12-01', value: 4 }]);
  });
});

describe('Fristen', () => {
  it('liefert offene Ziel- und Meilensteinfristen inkl. überfälliger, sortiert', () => {
    const g = newGoal({
      areaId: area.id,
      title: 'Thesis',
      dueDate: '2027-01-10',
      milestones: [
        { id: 'm1', title: 'Gliederung', dueDate: '2026-12-20', doneAt: null },
        { id: 'm2', title: 'Erledigt', dueDate: '2026-12-24', doneAt: '2026-12-22T00:00:00Z' },
        { id: 'm3', title: 'Zu weit', dueDate: '2027-06-01', doneAt: null },
      ],
    });
    const done = newGoal({ areaId: area.id, title: 'fertig', status: 'done', dueDate: '2026-12-25' });
    const d = upcomingDeadlines([g, done], REF, 30);
    expect(d.map((x) => [x.title, x.daysLeft])).toEqual([
      ['Gliederung', -3],
      ['Thesis', 18],
    ]);
  });
});

describe('Statistik', () => {
  const a2 = newArea({ name: 'Sport', weeklyTargetMinutes: 180 });
  const acts = [
    newActivity({ areaId: area.id, date: '2026-12-21', durationMinutes: 90 }),
    newActivity({ areaId: a2.id, date: '2026-12-22', durationMinutes: 60 }),
    newActivity({ areaId: a2.id, date: '2026-12-23', durationMinutes: 30 }),
    newActivity({ areaId: a2.id, date: '2026-12-15', durationMinutes: 45 }),
  ];

  it('Zeit nach Bereich im Zeitraum', () => {
    expect(minutesByArea(acts, [area, a2], '2026-12-21', '2026-12-27').map((x) => [x.name, x.minutes])).toEqual([
      ['Studium', 90],
      ['Sport', 90],
    ]);
  });

  it('Soll-Ist nur für Bereiche mit Budget', () => {
    expect(targetVsActual([area, a2], acts, REF)).toEqual([expect.objectContaining({ name: 'Sport', target: 180, actual: 90 })]);
  });

  it('Wochenvergleich mit Vorwoche', () => {
    const c = weekComparison(acts, [area, a2], '2026-12-21');
    expect(c.current).toBe(180);
    expect(c.previous).toBe(45);
    expect(c.perArea.find((x) => x.name === 'Sport')).toMatchObject({ current: 90, previous: 45, delta: 45 });
  });

  it('Serie aktiver Tage', () => {
    expect(currentStreak(acts, REF)).toBe(3);
    expect(currentStreak(acts, '2026-12-24')).toBe(3); // heute noch offen
    expect(currentStreak(acts, '2026-12-26')).toBe(0);
  });

  it('Kennzahlen aggregieren nur Werte derselben Kennzahl', () => {
    const m: MetricDef = { id: 'pages', name: 'Seiten', unit: 'Seiten', aggregation: 'sum', period: 'week', showOnDashboard: true };
    const avg: MetricDef = { ...m, id: 'w', aggregation: 'avg' };
    const data = [
      newActivity({ areaId: area.id, date: '2026-12-21', metricId: 'pages', quantity: 20 }),
      newActivity({ areaId: area.id, date: '2026-12-22', metricId: 'pages', quantity: 30 }),
      newActivity({ areaId: area.id, date: '2026-12-22', metricId: 'w', quantity: 80 }),
      newActivity({ areaId: area.id, date: '2026-12-23', metricId: 'w', quantity: 79 }),
    ];
    expect(metricValue(m, data, REF)).toBe(50);
    expect(metricValue(avg, data, REF)).toBe(79.5);
    expect(metricValue(m, data, '2026-11-01')).toBeNull();
  });

  it('CSV mit Semikolon, Dezimalkomma und Escaping', () => {
    const csv = toCSV([{ a: 'x;y', b: 1.5 }], [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }]);
    expect(csv).toBe('A;B\n"x;y";1,5');
  });
});

describe('Wochenreview & Suche', () => {
  it('sammelt Meilensteine und offene Wochenziele', () => {
    const g = newGoal({
      areaId: area.id,
      title: 'Thesis',
      milestones: [{ id: 'm', title: 'Kapitel 1', doneAt: '2026-12-22T09:00:00Z' }],
    });
    const r = buildWeeklyReview(
      {
        areas: [area],
        goals: [g],
        activities: [],
        journal: [],
        dailyPriorities: [],
        weekPlans: [{ id: '2026-12-21', reflection: '', updatedAt: '', priorities: [
          { id: '1', text: 'A', done: true },
          { id: '2', text: 'B', done: false },
        ] }],
        settings: defaultSettings(),
      },
      '2026-12-21',
    );
    expect(r.milestones.map((m) => m.title)).toEqual(['Kapitel 1']);
    expect(r.openPriorities.map((p) => p.text)).toEqual(['B']);
  });

  it('Suche über Text, Titel und verknüpfte Ziele', () => {
    const e1 = newJournalEntry({ text: 'Heute gut gelernt', goalIds: ['g1'] });
    const e2 = newJournalEntry({ title: 'Sport', text: 'Laufen' });
    const title = (id: string) => (id === 'g1' ? 'Statistik Prüfung' : '');
    expect(searchJournal([e1, e2], 'prüfung gelernt', title)).toEqual([e1]);
    expect(searchJournal([e1, e2], 'SPORT', title)).toEqual([e2]);
    expect(searchJournal([e1, e2], '  ', title)).toHaveLength(2);
  });
});
