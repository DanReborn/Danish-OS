import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { addDays, endOfWeek, fmtDate, fmtHours, fmtLong, fmtMinutes, fmtNumber, isoWeek, startOfWeek, today } from '../../domain/dates';
import { activitiesInRange, minutesByArea, totalMinutes } from '../../domain/stats';
import { useStore } from '../../state/store';
import { useFeedback } from '../components/feedback';
import { TimerPanel } from '../components/Timer';
import { Button, Card, Empty, IconButton, PageHeader } from '../components/ui';
import { useCapture } from '../forms/ActivityForm';

export function TimePage() {
  const { data, remove, restore } = useStore();
  const { openActivity, editActivity } = useCapture();
  const { toast } = useFeedback();
  const [week, setWeek] = useState(startOfWeek(today()));
  const to = endOfWeek(week);
  const acts = activitiesInRange(data.activities, week, to).sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
  );
  const byDay = [...new Set(acts.map((a) => a.date))];
  const perArea = minutesByArea(data.activities, data.areas, week, to);
  const isCurrent = week === startOfWeek(today());

  return (
    <>
      <PageHeader
        title="Zeiterfassung"
        subtitle="Wie eine Arbeitszeiterfassung – per Timer oder manuell nachtragen."
        actions={
          <Button variant="primary" onClick={() => openActivity()}>
            <Plus size={15} /> Manuell erfassen
          </Button>
        }
      />

      <Card title="Timer" className="mb-6">
        <TimerPanel />
      </Card>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <IconButton label="Vorherige Woche" onClick={() => setWeek(addDays(week, -7))}>
            <ChevronLeft size={18} />
          </IconButton>
          <div className="min-w-44 text-center">
            <div className="text-sm font-medium">KW {isoWeek(week)}</div>
            <div className="text-xs text-faint">
              {fmtDate(week)} – {fmtDate(to)}
            </div>
          </div>
          <IconButton label="Nächste Woche" disabled={isCurrent} onClick={() => setWeek(addDays(week, 7))}>
            <ChevronRight size={18} />
          </IconButton>
          {!isCurrent && (
            <Button size="sm" variant="ghost" onClick={() => setWeek(startOfWeek(today()))}>
              Heute
            </Button>
          )}
        </div>
        <div className="num text-sm text-muted">
          Summe <span className="font-semibold text-ink">{fmtHours(totalMinutes(acts))}</span> · {acts.length} Einträge
        </div>
      </div>

      {perArea.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          {perArea.map((p) => (
            <span key={p.areaId} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs">
              <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
              {p.name}
              <span className="num text-muted">{fmtMinutes(p.minutes)}</span>
            </span>
          ))}
        </div>
      )}

      {acts.length === 0 ? (
        <Empty action={<Button size="sm" onClick={() => openActivity({ date: isCurrent ? today() : week })}>Aktivität erfassen</Button>}>
          In dieser Woche wurde nichts erfasst.
        </Empty>
      ) : (
        <div className="space-y-6">
          {byDay.map((day) => {
            const list = acts.filter((a) => a.date === day);
            return (
              <section key={day}>
                <h2 className="mb-2 flex items-baseline justify-between text-sm">
                  <span className="font-medium">{fmtLong(day)}</span>
                  <span className="num text-xs text-muted">{fmtMinutes(totalMinutes(list))}</span>
                </h2>
                <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
                  {list.map((a) => {
                    const area = data.areas.find((x) => x.id === a.areaId);
                    const goal = data.goals.find((g) => g.id === a.goalId);
                    const metric = area?.metrics.find((m) => m.id === a.metricId);
                    const unit = metric?.unit ?? (goal?.type === 'quantitative' ? goal.unit : '');
                    return (
                      <li key={a.id} className="group flex items-center gap-3 px-4 py-3">
                        <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: area?.color }} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm">
                            {area?.name}
                            {goal && <span className="text-muted"> · {goal.title}</span>}
                          </div>
                          <div className="truncate text-xs text-faint">
                            {[a.note, a.quantity != null ? `${fmtNumber(a.quantity, 2)} ${unit}`.trim() : null].filter(Boolean).join(' · ') || '—'}
                          </div>
                        </div>
                        <span className="num shrink-0 text-sm font-medium">{a.durationMinutes ? fmtMinutes(a.durationMinutes) : '✓'}</span>
                        <IconButton label="Aktivität bearbeiten" onClick={() => editActivity(a)}>
                          <Pencil size={14} />
                        </IconButton>
                        <IconButton
                          label="Aktivität löschen"
                          onClick={async () => {
                            await remove('activities', a.id);
                            toast('Aktivität gelöscht', { label: 'Rückgängig', run: () => restore('activities', a.id) });
                          }}
                        >
                          <Trash2 size={14} />
                        </IconButton>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
