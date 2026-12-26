import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Repository } from '../src/data/repository';
import { defaultSettings, newActivity, newArea, newGoal, newJournalEntry } from '../src/domain/factories';
import { buildBackup, validateBackup } from '../src/domain/validation';

let repo: Repository;
let n = 0;

beforeEach(async () => {
  repo = await Repository.open(`test-${++n}`);
});
afterEach(() => repo.close());

async function seed() {
  const area = newArea({ name: 'Studium', order: 0 });
  const other = newArea({ name: 'Sport', order: 1 });
  const goal = newGoal({ areaId: area.id, title: 'Prüfung', type: 'time', targetValue: 40 });
  const act = newActivity({ areaId: area.id, goalId: goal.id, durationMinutes: 60 });
  const note = newJournalEntry({ text: 'Erkenntnis', goalIds: [goal.id] });
  await repo.putArea(area);
  await repo.putArea(other);
  await repo.putGoal(goal);
  await repo.putActivity(act);
  await repo.putJournal(note);
  await repo.putDailyPriority({ id: 'p1', date: '2026-12-26', text: 'Lernen', done: false, goalId: goal.id });
  return { area, other, goal, act, note };
}

describe('Repository – Lebenszyklus', () => {
  it('erstellt und bearbeitet Einträge', async () => {
    const { area, goal } = await seed();
    await repo.putArea({ ...area, name: 'Master-Studium', color: '#123456', icon: 'book' });
    await repo.putGoal({ ...goal, title: 'Klausur' });
    const d = await repo.loadAll();
    expect(d.areas.find((a) => a.id === area.id)).toMatchObject({ name: 'Master-Studium', color: '#123456', icon: 'book' });
    expect(d.goals[0].title).toBe('Klausur');
    expect(d.activities).toHaveLength(1);
  });

  it('ordnet Bereiche neu', async () => {
    const { area, other } = await seed();
    await repo.reorderAreas([other.id, area.id]);
    expect((await repo.loadAll()).areas.map((a) => a.name)).toEqual(['Sport', 'Studium']);
  });

  it('archiviert und stellt wieder her', async () => {
    const { area, goal } = await seed();
    await repo.archive('areas', area.id);
    await repo.archive('goals', goal.id);
    let d = await repo.loadAll();
    expect(d.areas.find((a) => a.id === area.id)!.archived).toBe(true);
    expect(d.goals[0].archived).toBe(true);
    await repo.unarchive('areas', area.id);
    await repo.unarchive('goals', goal.id);
    d = await repo.loadAll();
    expect(d.areas.find((a) => a.id === area.id)!.archived).toBe(false);
    expect(d.goals[0].archived).toBe(false);
  });

  it('löscht in den Papierkorb und stellt wieder her', async () => {
    const { act, note } = await seed();
    await repo.softDelete('activities', act.id);
    await repo.softDelete('journal', note.id);
    let d = await repo.loadAll();
    expect(d.activities[0].deletedAt).toBeTruthy();
    expect(d.journal[0].deletedAt).toBeTruthy();
    await repo.restore('activities', act.id);
    await repo.restore('journal', note.id);
    d = await repo.loadAll();
    expect(d.activities[0].deletedAt).toBeNull();
    expect(d.journal[0].deletedAt).toBeNull();
  });

  it('endgültiges Löschen eines Ziels erhält Zeit und entfernt Verknüpfungen', async () => {
    const { goal, act } = await seed();
    await repo.purge('goals', goal.id);
    const d = await repo.loadAll();
    expect(d.goals).toHaveLength(0);
    expect(d.activities.find((a) => a.id === act.id)!.goalId).toBeNull();
    expect(d.journal[0].goalIds).toEqual([]);
    expect(d.dailyPriorities[0].goalId).toBeNull();
  });

  it('endgültiges Löschen eines Bereichs entfernt abhängige Ziele und Aktivitäten', async () => {
    const { area, other } = await seed();
    await repo.putActivity(newActivity({ areaId: other.id, durationMinutes: 30 }));
    await repo.purge('areas', area.id);
    const d = await repo.loadAll();
    expect(d.areas.map((a) => a.id)).toEqual([other.id]);
    expect(d.goals).toHaveLength(0);
    expect(d.activities.map((a) => a.areaId)).toEqual([other.id]);
    expect(d.journal[0].goalIds).toEqual([]);
  });
});

describe('Backup', () => {
  it('Export → Validierung → Import ergibt identischen Bestand', async () => {
    await seed();
    const before = await repo.loadAll();
    const file = JSON.parse(JSON.stringify(buildBackup(before)));
    const res = validateBackup(file);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const target = await Repository.open(`import-${n}`);
    await target.replaceAll(res.data);
    const after = await target.loadAll();
    target.close();
    expect(after.areas).toEqual(before.areas);
    expect(after.goals).toEqual(before.goals);
    expect(after.activities).toEqual(before.activities);
    expect(after.journal).toEqual(before.journal);
    expect(after.settings.sync.enabled).toBe(false);
  });

  it('weist ungültige Dateien mit verständlichen Fehlern ab', async () => {
    const { area } = await seed();
    const d = await repo.loadAll();
    expect(validateBackup('x')).toMatchObject({ ok: false });
    expect(validateBackup({ app: 'other', schemaVersion: 1, data: d })).toMatchObject({ ok: false });

    const broken = buildBackup({
      ...d,
      goals: [{ ...d.goals[0], areaId: 'gibt-es-nicht', type: 'unsinn' as never }],
      activities: [{ ...d.activities[0], durationMinutes: -5 }, { ...d.activities[0] }],
      areas: [{ ...area, name: '' }],
    });
    const res = validateBackup(JSON.parse(JSON.stringify(broken)));
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.errors.join('\n')).toMatch(/Name fehlt/);
    expect(res.errors.join('\n')).toMatch(/unbekannten Bereich/);
    expect(res.errors.join('\n')).toMatch(/Zieltyp ungültig/);
    expect(res.errors.join('\n')).toMatch(/Dauer ungültig/);
    expect(res.errors.join('\n')).toMatch(/doppelte ID/);
  });

  it('ergänzt fehlende Einstellungen tolerant und aktiviert nie Sync', () => {
    const res = validateBackup({
      app: 'danish-os',
      schemaVersion: 1,
      data: { areas: [], goals: [], activities: [], journal: [], dailyPriorities: [], weekPlans: [], settings: { theme: 'dark', sync: { enabled: true, provider: 'x' } } },
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.settings.theme).toBe('dark');
    expect(res.data.settings.widgets.length).toBe(defaultSettings().widgets.length);
    expect(res.data.settings.sync.enabled).toBe(false);
  });
});

describe('Datenbank-Upgrade', () => {
  it('übernimmt bestehende Daten aus Version 1', async () => {
    const { openDB } = await import('idb');
    const v1 = await openDB('upgrade-test', 1, {
      upgrade(db) {
        db.createObjectStore('areas', { keyPath: 'id' });
        const goals = db.createObjectStore('goals', { keyPath: 'id' });
        goals.createIndex('byArea', 'areaId');
        const acts = db.createObjectStore('activities', { keyPath: 'id' });
        acts.createIndex('byDate', 'date');
        acts.createIndex('byArea', 'areaId');
        db.createObjectStore('journal', { keyPath: 'id' }).createIndex('byDate', 'date');
        db.createObjectStore('dailyPriorities', { keyPath: 'id' }).createIndex('byDate', 'date');
        db.createObjectStore('weekPlans', { keyPath: 'id' });
        db.createObjectStore('settings', { keyPath: 'id' });
      },
    });
    await v1.put('areas', newArea({ name: 'Bestand' }));
    v1.close();
    const r = await Repository.open('upgrade-test');
    expect((await r.loadAll()).areas.map((a) => a.name)).toEqual(['Bestand']);
    expect(await r.getTombstones()).toEqual([]);
    r.close();
  });
});
