import { Archive, ArchiveRestore, ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { fmtHours } from '../../domain/dates';
import { newArea } from '../../domain/factories';
import { liveGoals } from '../../domain/selectors';
import { totalMinutes } from '../../domain/stats';
import type { Area } from '../../domain/types';
import { useStore } from '../../state/store';
import { useFeedback } from '../components/feedback';
import { AreaBadge } from '../components/icons';
import { Button, Card, Empty, IconButton, Modal, PageHeader } from '../components/ui';
import { AreaForm } from '../forms/AreaForm';

export function AreasPage() {
  const { data, moveArea, archive, unarchive, remove, restore } = useStore();
  const { toast, confirm } = useFeedback();
  const [editing, setEditing] = useState<Area | null>(null);

  const all = data.areas.filter((a) => !a.deletedAt);
  const active = all.filter((a) => !a.archived);
  const archived = all.filter((a) => a.archived);
  const goals = liveGoals(data);

  const del = async (a: Area) => {
    const n = goals.filter((g) => g.areaId === a.id).length;
    const ok = await confirm({
      title: `„${a.name}“ löschen?`,
      message: `Der Bereich${n ? ` inkl. ${n} Ziel(en)` : ''} wird in den Papierkorb verschoben und kann unter Einstellungen wiederhergestellt werden.`,
      confirmLabel: 'In Papierkorb',
      danger: true,
    });
    if (!ok) return;
    await remove('areas', a.id);
    toast('Bereich gelöscht', { label: 'Rückgängig', run: () => restore('areas', a.id) });
  };

  const row = (a: Area, i: number, list: Area[]) => {
    const n = goals.filter((g) => g.areaId === a.id && !g.archived).length;
    const min = totalMinutes(data.activities.filter((x) => x.areaId === a.id && !x.deletedAt));
    return (
      <li key={a.id} className="flex items-center gap-3 py-3">
        <AreaBadge color={a.color} icon={a.icon} size={36} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{a.name}</div>
          <div className="text-xs text-faint">
            {n} {n === 1 ? 'Ziel' : 'Ziele'} · {fmtHours(min)} erfasst
            {a.weeklyTargetMinutes ? ` · Budget ${fmtHours(a.weeklyTargetMinutes)}/Woche` : ''}
            {a.metrics.length ? ` · ${a.metrics.length} Kennzahl${a.metrics.length > 1 ? 'en' : ''}` : ''}
          </div>
        </div>
        {!a.archived && (
          <>
            <IconButton label={`${a.name} nach oben`} disabled={i === 0} onClick={() => moveArea(a.id, -1)}>
              <ArrowUp size={15} />
            </IconButton>
            <IconButton label={`${a.name} nach unten`} disabled={i === list.length - 1} onClick={() => moveArea(a.id, 1)}>
              <ArrowDown size={15} />
            </IconButton>
          </>
        )}
        <IconButton label={`${a.name} bearbeiten`} onClick={() => setEditing(a)}>
          <Pencil size={15} />
        </IconButton>
        {a.archived ? (
          <IconButton label={`${a.name} wiederherstellen`} onClick={async () => { await unarchive('areas', a.id); toast('Bereich wieder aktiv'); }}>
            <ArchiveRestore size={15} />
          </IconButton>
        ) : (
          <IconButton label={`${a.name} archivieren`} onClick={async () => { await archive('areas', a.id); toast('Bereich archiviert', { label: 'Rückgängig', run: () => unarchive('areas', a.id) }); }}>
            <Archive size={15} />
          </IconButton>
        )}
        <IconButton label={`${a.name} löschen`} onClick={() => del(a)}>
          <Trash2 size={15} />
        </IconButton>
      </li>
    );
  };

  return (
    <>
      <PageHeader
        title="Lebensbereiche"
        subtitle="Deine Bereiche sind frei konfigurierbar: Name, Farbe, Icon, Reihenfolge, Wochenbudget und eigene Kennzahlen."
        actions={
          <Button variant="primary" onClick={() => setEditing(newArea({ name: '', order: data.areas.length, color: '#3b5b7a', icon: 'target' }))}>
            <Plus size={15} /> Neuer Bereich
          </Button>
        }
      />
      <Card title={`Aktiv (${active.length})`}>
        {active.length === 0 ? <Empty>Keine aktiven Bereiche.</Empty> : <ul className="-my-3 divide-y divide-line">{active.map(row)}</ul>}
      </Card>
      {archived.length > 0 && (
        <Card title={`Archiviert (${archived.length})`} subtitle="Ausgeblendet, Daten bleiben vollständig erhalten." className="mt-5">
          <ul className="-my-3 divide-y divide-line opacity-80">{archived.map(row)}</ul>
        </Card>
      )}

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing && data.areas.some((a) => a.id === editing.id) ? 'Bereich bearbeiten' : 'Neuer Lebensbereich'}
        wide
        footer={
          <>
            <Button onClick={() => setEditing(null)}>Abbrechen</Button>
            <Button variant="primary" type="submit" form="area-form">Speichern</Button>
          </>
        }
      >
        {editing && <AreaForm key={editing.id} initial={editing} onDone={() => setEditing(null)} />}
      </Modal>
    </>
  );
}
