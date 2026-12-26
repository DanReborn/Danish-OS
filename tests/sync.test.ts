import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { Repository } from '../src/data/repository';
import { defaultSettings, newActivity, newArea, newGoal, newJournalEntry } from '../src/domain/factories';
import { EMPTY_SYNC_DATA, mergeSyncData, parseSyncDoc } from '../src/domain/sync';
import type { SyncDoc } from '../src/domain/types';
import { syncOnce, type RemoteStore } from '../src/sync/engine';

/** Simulierter Cloud-Speicher mit Revisionsprüfung wie bei Dropbox. */
function memoryRemote() {
  let file: { json: string; rev: number } | null = null;
  const remote: RemoteStore & { writes: number; interfere?: () => void } = {
    writes: 0,
    async read() {
      return file ? { raw: JSON.parse(file.json), rev: String(file.rev) } : null;
    },
    async write(doc: SyncDoc, rev: string | null) {
      remote.interfere?.();
      remote.interfere = undefined;
      if ((file ? String(file.rev) : null) !== rev) return 'conflict';
      file = { json: JSON.stringify(doc), rev: (file?.rev ?? 0) + 1 };
      remote.writes++;
      return 'ok';
    },
  };
  return remote;
}

let n = 0;
const open: Repository[] = [];
const device = async () => {
  const r = await Repository.open(`sync-${++n}`);
  open.push(r);
  return r;
};
afterEach(() => open.splice(0).forEach((r) => r.close()));
const sleep = () => new Promise((r) => setTimeout(r, 5));

describe('mergeSyncData', () => {
  it('neuere Änderung gewinnt, Tombstones entfernen, Verweise werden bereinigt', () => {
    const area = newArea({ name: 'A', updatedAt: '2026-01-01' });
    const goal = newGoal({ areaId: area.id, title: 'alt', updatedAt: '2026-01-01' });
    const newer = { ...goal, title: 'neu', updatedAt: '2026-02-01' };
    const act = newActivity({ areaId: area.id, goalId: goal.id });
    const j = newJournalEntry({ goalIds: [goal.id] });
    const m1 = mergeSyncData({ ...EMPTY_SYNC_DATA, areas: [area], goals: [goal] }, { ...EMPTY_SYNC_DATA, areas: [area], goals: [newer] }, []);
    expect(m1.goals[0].title).toBe('neu');
    const m2 = mergeSyncData({ ...EMPTY_SYNC_DATA, areas: [area], goals: [goal], activities: [act], journal: [j] }, EMPTY_SYNC_DATA, [
      { id: goal.id, at: '2026-03-01' },
    ]);
    expect(m2.goals).toHaveLength(0);
    expect(m2.activities[0].goalId).toBeNull();
    expect(m2.journal[0].goalIds).toEqual([]);
  });

  it('lehnt fremde oder kaputte Sync-Dateien ab', () => {
    expect(parseSyncDoc({ foo: 1 }).ok).toBe(false);
    expect(parseSyncDoc({ app: 'danish-os-sync', schemaVersion: 99, data: EMPTY_SYNC_DATA }).ok).toBe(false);
    expect(parseSyncDoc({ app: 'danish-os-sync', schemaVersion: 1, data: { ...EMPTY_SYNC_DATA, goals: [{ id: 'x' }] } }).ok).toBe(false);
  });
});

describe('Zwei Geräte (iPhone + Mac)', () => {
  it('überträgt Neues in beide Richtungen ohne Verluste', async () => {
    const cloud = memoryRemote();
    const mac = await device();
    const phone = await device();
    const area = newArea({ name: 'Studium' });
    await mac.putArea(area);
    await mac.putSettings({ ...defaultSettings(), theme: 'dark' });
    await syncOnce(mac, cloud);
    const r = await syncOnce(phone, cloud);
    expect(r.changedLocal).toBe(true);
    expect((await phone.loadAll()).areas.map((a) => a.name)).toEqual(['Studium']);
    expect((await phone.loadAll()).settings.theme).toBe('system'); // Einstellungen bleiben pro Gerät

    // gleichzeitig offline auf beiden Geräten erfasst
    await mac.putActivity(newActivity({ areaId: area.id, durationMinutes: 30, note: 'Mac' }));
    await phone.putActivity(newActivity({ areaId: area.id, durationMinutes: 45, note: 'iPhone' }));
    await syncOnce(phone, cloud);
    await syncOnce(mac, cloud);
    await syncOnce(phone, cloud);
    for (const d of [mac, phone]) expect((await d.loadAll()).activities.map((a) => a.note).sort()).toEqual(['Mac', 'iPhone']);
  });

  it('Bearbeitung: letzte Änderung gewinnt; Papierkorb und endgültiges Löschen werden übertragen', async () => {
    const cloud = memoryRemote();
    const mac = await device();
    const phone = await device();
    const area = newArea({ name: 'Sport' });
    const goal = newGoal({ areaId: area.id, title: 'Laufen' });
    const act = newActivity({ areaId: area.id, goalId: goal.id, durationMinutes: 20 });
    await mac.putArea(area);
    await mac.putGoal(goal);
    await mac.putActivity(act);
    await syncOnce(mac, cloud);
    await syncOnce(phone, cloud);

    await mac.putGoal({ ...goal, title: 'Laufen 5 km' });
    await sleep();
    await phone.putGoal({ ...goal, title: 'Halbmarathon' });
    await syncOnce(mac, cloud);
    await syncOnce(phone, cloud);
    await syncOnce(mac, cloud);
    expect((await mac.loadAll()).goals[0].title).toBe('Halbmarathon');

    await phone.softDelete('activities', act.id);
    await syncOnce(phone, cloud);
    await syncOnce(mac, cloud);
    expect((await mac.loadAll()).activities[0].deletedAt).toBeTruthy();

    await mac.purge('goals', goal.id);
    await syncOnce(mac, cloud);
    await syncOnce(phone, cloud);
    const p = await phone.loadAll();
    expect(p.goals).toHaveLength(0);
    expect(p.activities[0].goalId).toBeNull();

    // Ein veraltetes Gerät darf das gelöschte Ziel nicht zurückbringen
    const stale = await device();
    await stale.putArea(area);
    await stale.putGoal(goal);
    await syncOnce(stale, cloud);
    expect((await stale.loadAll()).goals).toHaveLength(0);
  });

  it('löst gleichzeitige Uploads per Wiederholung auf', async () => {
    const cloud = memoryRemote();
    const mac = await device();
    const phone = await device();
    const area = newArea({ name: 'X' });
    await mac.putArea(area);
    await phone.putArea(newArea({ name: 'Y' }));
    await syncOnce(mac, cloud);
    // iPhone liest, währenddessen schreibt der Mac erneut → Konflikt → zweiter Versuch
    await mac.putActivity(newActivity({ areaId: area.id, durationMinutes: 5 }));
    let interfered = false;
    cloud.interfere = () => {
      if (interfered) return;
      interfered = true;
      void syncOnce(mac, cloud);
    };
    await syncOnce(phone, cloud);
    await syncOnce(mac, cloud);
    await syncOnce(phone, cloud);
    const names = (await phone.loadAll()).areas.map((a) => a.name).sort();
    expect(names).toEqual(['X', 'Y']);
    expect((await phone.loadAll()).activities).toHaveLength(1);
  });

  it('Backup-Import ersetzt den Bestand auch auf anderen Geräten', async () => {
    const cloud = memoryRemote();
    const mac = await device();
    const phone = await device();
    const a = newArea({ name: 'Alt' });
    await mac.putArea(a);
    await syncOnce(mac, cloud);
    await syncOnce(phone, cloud);
    const b = newArea({ name: 'Neu' });
    await mac.replaceAll({ ...EMPTY_SYNC_DATA, areas: [b], settings: defaultSettings() }, { markNewest: true });
    await syncOnce(mac, cloud);
    await syncOnce(phone, cloud);
    expect((await phone.loadAll()).areas.map((x) => x.name)).toEqual(['Neu']);
  });
});
