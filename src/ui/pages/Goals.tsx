import { Archive, ArchiveRestore, Check, ChevronDown, LineChart as LineIcon, Pencil, Plus, Timer, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { GOAL_STATUS_LABELS, GOAL_TYPE_LABELS, PRIORITY_LABELS } from '../../domain/defaults';
import { fmtDate, fmtMinutes } from '../../domain/dates';
import { newGoal } from '../../domain/factories';
import { activitiesForGoal, goalHistory, goalProgress, goalTarget, goalUnit } from '../../domain/progress';
import { activeAreas, byPriority, liveGoals } from '../../domain/selectors';
import type { Goal } from '../../domain/types';
import { useStore } from '../../state/store';
import { GoalHistoryChart } from '../components/charts';
import { useFeedback } from '../components/feedback';
import { AreaBadge } from '../components/icons';
import { ProgressView } from '../components/progress';
import { Button, Card, Empty, IconButton, Modal, PageHeader, Segmented, cx } from '../components/ui';
import { useCapture } from '../forms/ActivityForm';
import { GoalForm } from '../forms/GoalForm';

type View = 'current' | 'closed' | 'archived';

export function GoalsPage({ focusId }: { focusId?: string }) {
  const { data } = useStore();
  const [view, setView] = useState<View>('current');
  const [areaFilter, setAreaFilter] = useState('all');
  const [editing, setEditing] = useState<Goal | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const areas = activeAreas(data.areas);
  const newForArea = (areaId?: string) =>
    setEditing(newGoal({ areaId: areaId ?? (areaFilter !== 'all' ? areaFilter : (areas[0]?.id ?? '')), title: '' }));

  useEffect(() => {
    if (!focusId) return;
    if (focusId === 'new') {
      if (areas.length) newForArea();
    } else {
      const g = data.goals.find((x) => x.id === focusId);
      if (g) {
        setView(g.archived ? 'archived' : g.status === 'done' || g.status === 'cancelled' ? 'closed' : 'current');
        setExpanded(g.id);
        setTimeout(() => document.getElementById(`goal-${g.id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId]);

  const goals = useMemo(() => {
    const visibleAreaIds = new Set(data.areas.filter((a) => !a.deletedAt && (view === 'archived' || !a.archived)).map((a) => a.id));
    return liveGoals(data)
      .filter((g) => visibleAreaIds.has(g.areaId))
      .filter((g) => areaFilter === 'all' || g.areaId === areaFilter)
      .filter((g) =>
        view === 'archived'
          ? g.archived
          : !g.archived && (view === 'closed' ? g.status === 'done' || g.status === 'cancelled' : g.status !== 'done' && g.status !== 'cancelled'),
      )
      .sort(byPriority);
  }, [data, view, areaFilter]);

  const grouped = data.areas
    .map((a) => ({ area: a, goals: goals.filter((g) => g.areaId === a.id) }))
    .filter((x) => x.goals.length);

  return (
    <>
      <PageHeader
        title="Ziele"
        subtitle="Fortschritt wird je nach Zieltyp automatisch aus deinen Daten berechnet."
        actions={
          <Button variant="primary" disabled={!areas.length} onClick={() => newForArea()}>
            <Plus size={15} /> Neues Ziel
          </Button>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Segmented<View>
          label="Ansicht"
          value={view}
          onChange={setView}
          options={[
            { value: 'current', label: 'Laufend' },
            { value: 'closed', label: 'Abgeschlossen' },
            { value: 'archived', label: 'Archiv' },
          ]}
        />
        <select aria-label="Nach Bereich filtern" className="input w-auto" value={areaFilter} onChange={(e) => setAreaFilter(e.target.value)}>
          <option value="all">Alle Bereiche</option>
          {data.areas.filter((a) => !a.deletedAt).map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>

      {!areas.length ? (
        <Empty>Lege zuerst einen Lebensbereich an.</Empty>
      ) : grouped.length === 0 ? (
        <Empty action={view === 'current' && <Button size="sm" onClick={() => newForArea()}>Erstes Ziel anlegen</Button>}>
          {view === 'current' ? 'Keine laufenden Ziele.' : view === 'closed' ? 'Noch keine abgeschlossenen Ziele.' : 'Das Archiv ist leer.'}
        </Empty>
      ) : (
        <div className="space-y-8">
          {grouped.map(({ area, goals }) => (
            <section key={area.id}>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-medium">
                <AreaBadge color={area.color} icon={area.icon} size={24} />
                {area.name}
                <span className="text-faint">· {goals.length}</span>
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {goals.map((g) => (
                  <GoalCard
                    key={g.id}
                    goal={g}
                    color={area.color}
                    expanded={expanded === g.id}
                    onToggle={() => setExpanded(expanded === g.id ? null : g.id)}
                    onEdit={() => setEditing(g)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing && data.goals.some((g) => g.id === editing.id) ? 'Ziel bearbeiten' : 'Neues Ziel'}
        wide
        footer={
          <>
            <Button onClick={() => setEditing(null)}>Abbrechen</Button>
            <Button variant="primary" type="submit" form="goal-form">Speichern</Button>
          </>
        }
      >
        {editing && <GoalForm key={editing.id} initial={editing} onDone={() => setEditing(null)} />}
      </Modal>
    </>
  );
}

function GoalCard({ goal: g, color, expanded, onToggle, onEdit }: { goal: Goal; color: string; expanded: boolean; onToggle: () => void; onEdit: () => void }) {
  const { data, toggleBinary, toggleMilestone, archive, unarchive, remove, restore } = useStore();
  const { toast, confirm } = useFeedback();
  const { openActivity } = useCapture();
  const progress = goalProgress(g, data.activities);
  const linked = activitiesForGoal(g, data.activities);
  const linkedMinutes = linked.reduce((s, a) => s + a.durationMinutes, 0);
  const history = expanded ? goalHistory(g, data.activities) : [];

  return (
    <Card className={cx('!p-4', g.archived && 'opacity-75')}>
      <div id={`goal-${g.id}`} className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-faint">
            <span className="rounded bg-surface-2 px-1.5 py-0.5">{GOAL_TYPE_LABELS[g.type].label}</span>
            <span className={cx(g.priority === 'high' && 'text-accent')}>Priorität {PRIORITY_LABELS[g.priority].toLowerCase()}</span>
            {g.status !== 'active' && <span>· {GOAL_STATUS_LABELS[g.status]}</span>}
            {g.dueDate && <span>· bis {fmtDate(g.dueDate)}</span>}
          </div>
          <h3 className="mt-1.5 font-medium leading-snug">{g.title}</h3>
          {g.description && <p className="mt-1 line-clamp-2 text-xs text-muted">{g.description}</p>}
        </div>
        {g.type === 'binary' && (
          <Button size="sm" variant={g.completedAt ? 'secondary' : 'primary'} onClick={() => toggleBinary(g.id)} aria-pressed={!!g.completedAt}>
            <Check size={13} /> {g.completedAt ? 'Erledigt' : 'Abhaken'}
          </Button>
        )}
      </div>

      <div className="mt-4">
        <ProgressView progress={progress} color={color} />
      </div>

      {g.milestones.length > 0 && (
        <ul className="mt-4 space-y-1.5">
          {g.milestones.map((m) => (
            <li key={m.id} className="flex items-center gap-2 text-sm">
              <button
                type="button"
                role="checkbox"
                aria-checked={!!m.doneAt}
                aria-label={`Meilenstein ${m.title}`}
                onClick={() => toggleMilestone(g.id, m.id)}
                className={cx('flex h-4 w-4 shrink-0 items-center justify-center rounded border', m.doneAt ? 'border-ink bg-ink text-bg' : 'border-line')}
              >
                {m.doneAt && <Check size={11} />}
              </button>
              <span className={cx('flex-1', m.doneAt && 'text-faint line-through')}>{m.title}</span>
              {m.dueDate && <span className="num text-xs text-faint">{fmtDate(m.dueDate)}</span>}
            </li>
          ))}
        </ul>
      )}

      {expanded && (
        <div className="mt-4 border-t border-line pt-4">
          <div className="mb-2 flex justify-between text-xs text-muted">
            <span>Historische Entwicklung</span>
            <span>
              {linked.length} Aktivitäten · {fmtMinutes(linkedMinutes)}
            </span>
          </div>
          {history.length < 2 ? (
            <p className="text-xs text-faint">Noch zu wenige Datenpunkte für einen Verlauf.</p>
          ) : (
            <GoalHistoryChart points={history} unit={goalUnit(g)} target={goalTarget(g)} color={color} height={170} />
          )}
        </div>
      )}

      <div className="mt-4 flex items-center gap-1 border-t border-line pt-3">
        {!g.archived && g.status !== 'done' && (
          <Button size="sm" variant="ghost" onClick={() => openActivity({ areaId: g.areaId, goalId: g.id })}>
            <Timer size={13} /> Erfassen
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onToggle} aria-expanded={expanded}>
          <LineIcon size={13} /> Verlauf <ChevronDown size={13} className={cx('transition-transform', expanded && 'rotate-180')} />
        </Button>
        <span className="flex-1" />
        <IconButton label="Ziel bearbeiten" onClick={onEdit}>
          <Pencil size={14} />
        </IconButton>
        {g.archived ? (
          <IconButton label="Ziel wiederherstellen" onClick={async () => { await unarchive('goals', g.id); toast('Ziel wiederhergestellt'); }}>
            <ArchiveRestore size={14} />
          </IconButton>
        ) : (
          <IconButton label="Ziel archivieren" onClick={async () => { await archive('goals', g.id); toast('Ziel archiviert', { label: 'Rückgängig', run: () => unarchive('goals', g.id) }); }}>
            <Archive size={14} />
          </IconButton>
        )}
        <IconButton
          label="Ziel löschen"
          onClick={async () => {
            if (!(await confirm({ title: `„${g.title}“ löschen?`, message: 'Das Ziel wird in den Papierkorb verschoben. Erfasste Zeiten bleiben erhalten.', confirmLabel: 'In Papierkorb', danger: true })))
              return;
            await remove('goals', g.id);
            toast('Ziel gelöscht', { label: 'Rückgängig', run: () => restore('goals', g.id) });
          }}
        >
          <Trash2 size={14} />
        </IconButton>
      </div>
    </Card>
  );
}
