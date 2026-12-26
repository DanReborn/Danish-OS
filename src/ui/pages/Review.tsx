import { ArrowDownRight, ArrowUpRight, Check, ChevronLeft, ChevronRight, Flag, Minus, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MAX_WEEK_PRIORITIES } from '../../domain/defaults';
import { addDays, fmtDate, fmtHours, fmtMinutes, fmtNumber, isoWeek, startOfWeek, today } from '../../domain/dates';
import { uid } from '../../domain/factories';
import { goalProgress, goalUnit } from '../../domain/progress';
import { buildWeeklyReview, emptyWeekPlan } from '../../domain/review';
import { currentGoals } from '../../domain/selectors';
import type { WeekPlan } from '../../domain/types';
import { useStore } from '../../state/store';
import { useFeedback } from '../components/feedback';
import { ProgressView } from '../components/progress';
import { Button, Card, Empty, IconButton, PageHeader, Stat, cx } from '../components/ui';

export function ReviewPage() {
  const { data } = useStore();
  const thisWeek = startOfWeek(today());
  const [week, setWeek] = useState(thisWeek);
  const review = buildWeeklyReview(data, week);
  const nextWeek = addDays(week, 7);
  const c = review.comparison;
  const delta = c.current - c.previous;

  return (
    <>
      <PageHeader
        title="Wochenreview"
        subtitle={`KW ${isoWeek(week)} · ${fmtDate(week)} – ${fmtDate(review.weekEnd)} · automatisch aus deinen Daten erstellt`}
        actions={
          <div className="flex items-center gap-1">
            <IconButton label="Vorherige Woche" onClick={() => setWeek(addDays(week, -7))}>
              <ChevronLeft size={18} />
            </IconButton>
            <Button size="sm" variant="ghost" disabled={week === thisWeek} onClick={() => setWeek(thisWeek)}>
              Aktuelle Woche
            </Button>
            <IconButton label="Nächste Woche" disabled={week >= thisWeek} onClick={() => setWeek(addDays(week, 7))}>
              <ChevronRight size={18} />
            </IconButton>
          </div>
        }
      />

      <section className="mb-6 grid grid-cols-2 gap-6 rounded-xl border border-line bg-surface p-5 md:grid-cols-4">
        <Stat label="Investierte Zeit" value={fmtHours(c.current)} hint={<Trend delta={delta} format={fmtMinutes} />} />
        <Stat label="Aktive Tage" value={`${c.activeDaysCurrent} / 7`} hint={<Trend delta={c.activeDaysCurrent - c.activeDaysPrevious} format={(n) => `${n} T`} />} />
        <Stat label="Erreichte Meilensteine" value={review.milestones.length} />
        <Stat label="Wochenziele offen" value={review.openPriorities.length} hint={review.plan.priorities.length ? `von ${review.plan.priorities.length}` : 'keine geplant'} />
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Investierte Zeit pro Lebensbereich" subtitle="Veränderung gegenüber Vorwoche">
          {c.perArea.length === 0 ? (
            <Empty>In dieser und der Vorwoche wurde keine Zeit erfasst.</Empty>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="label-caps text-left">
                  <th className="pb-2 font-medium">Bereich</th>
                  <th className="pb-2 text-right font-medium">Woche</th>
                  <th className="pb-2 text-right font-medium">Vorwoche</th>
                  <th className="pb-2 text-right font-medium">Δ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {c.perArea.map((r) => (
                  <tr key={r.areaId}>
                    <td className="py-2">
                      <span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: r.color }} />
                      {r.name}
                    </td>
                    <td className="num py-2 text-right">{fmtMinutes(r.current)}</td>
                    <td className="num py-2 text-right text-muted">{fmtMinutes(r.previous)}</td>
                    <td className="py-2 text-right">
                      <Trend delta={r.delta} format={fmtMinutes} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card title="Erreichte Meilensteine">
          {review.milestones.length === 0 ? (
            <Empty>Keine Meilensteine in dieser Woche abgeschlossen.</Empty>
          ) : (
            <ul className="space-y-2.5">
              {review.milestones.map((m, i) => (
                <li key={i} className="flex items-start gap-3 text-sm">
                  <Flag size={15} className="mt-0.5 shrink-0 text-ok" />
                  <div className="min-w-0 flex-1">
                    <div>{m.title}</div>
                    {m.title !== m.goal.title && <div className="text-xs text-faint">{m.goal.title}</div>}
                  </div>
                  <span className="num text-xs text-faint">{fmtDate(m.date)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Fortschritt der wichtigsten Ziele" subtitle="Nach Priorität, mit Beitrag dieser Woche">
          {review.topGoals.length === 0 ? (
            <Empty>Keine laufenden Ziele.</Empty>
          ) : (
            <ul className="space-y-4">
              {review.topGoals.map(({ goal, weekMinutes, weekQuantity }) => {
                const area = data.areas.find((a) => a.id === goal.areaId);
                return (
                  <li key={goal.id}>
                    <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                      <span className="truncate">{goal.title}</span>
                      <span className="num shrink-0 text-xs text-muted">
                        {weekMinutes > 0 && `+${fmtMinutes(weekMinutes)}`}
                        {weekQuantity > 0 && goal.type === 'quantitative' && ` · +${fmtNumber(weekQuantity)} ${goalUnit(goal)}`}
                        {weekMinutes === 0 && weekQuantity === 0 && 'diese Woche ohne Aktivität'}
                      </span>
                    </div>
                    <ProgressView progress={goalProgress(goal, data.activities, review.weekEnd < today() ? review.weekEnd : today())} color={area?.color} compact />
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <WeekPrioritiesCard key={`cur-${week}`} weekStart={week} title="Wochenziele dieser Woche" subtitle="Was hattest du dir vorgenommen? Offene Punkte = nicht erreicht." editable={false} />

        <ReflectionCard key={`refl-${week}`} weekStart={week} />

        <WeekPrioritiesCard
          key={`next-${nextWeek}`}
          weekStart={nextWeek}
          title={`Prioritäten für KW ${isoWeek(nextWeek)}`}
          subtitle={`Maximal ${MAX_WEEK_PRIORITIES} – Fokus für die kommende Woche`}
          editable
        />
      </div>
    </>
  );
}

function Trend({ delta, format }: { delta: number; format: (n: number) => string }) {
  if (delta === 0)
    return (
      <span className="inline-flex items-center gap-0.5 text-xs text-faint">
        <Minus size={12} /> unverändert
      </span>
    );
  const up = delta > 0;
  return (
    <span className={cx('num inline-flex items-center gap-0.5 text-xs', up ? 'text-ok' : 'text-warn')}>
      {up ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
      {up ? '+' : '−'}
      {format(Math.abs(delta))}
    </span>
  );
}

function usePlan(weekStart: string): [WeekPlan, (p: WeekPlan) => Promise<void>] {
  const { data, saveWeekPlan } = useStore();
  const plan = data.weekPlans.find((p) => p.id === weekStart) ?? emptyWeekPlan(weekStart);
  return [plan, saveWeekPlan];
}

function ReflectionCard({ weekStart }: { weekStart: string }) {
  const [plan, save] = usePlan(weekStart);
  const { toast } = useFeedback();
  const [text, setText] = useState(plan.reflection);
  useEffect(() => setText(plan.reflection), [plan.reflection]);
  const dirty = text !== plan.reflection;
  return (
    <Card title="Persönliche Reflexion" subtitle="Was lief gut? Was nehme ich mit? Was lasse ich los?" className="lg:col-span-2">
      <textarea className="input min-h-32 leading-relaxed" value={text} onChange={(e) => setText(e.target.value)} aria-label="Wochenreflexion" />
      <div className="mt-3 flex items-center justify-end gap-3">
        {dirty && <span className="text-xs text-faint">Ungespeicherte Änderungen</span>}
        <Button
          variant="primary"
          size="sm"
          disabled={!dirty}
          onClick={async () => {
            await save({ ...plan, reflection: text });
            toast('Reflexion gespeichert');
          }}
        >
          Speichern
        </Button>
      </div>
    </Card>
  );
}

function WeekPrioritiesCard({ weekStart, title, subtitle, editable }: { weekStart: string; title: string; subtitle: string; editable: boolean }) {
  const { data } = useStore();
  const [plan, save] = usePlan(weekStart);
  const [text, setText] = useState('');
  const [goalId, setGoalId] = useState('');
  const goals = currentGoals(data);
  const full = plan.priorities.length >= MAX_WEEK_PRIORITIES;

  return (
    <Card title={title} subtitle={subtitle}>
      {plan.priorities.length === 0 && !editable ? (
        <Empty>Für diese Woche wurden keine Prioritäten festgelegt. Plane sie im Review der Vorwoche.</Empty>
      ) : (
        <ul className="space-y-2">
          {plan.priorities.map((p) => {
            const g = data.goals.find((x) => x.id === p.goalId);
            return (
              <li key={p.id} className="group flex items-center gap-3">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={p.done}
                  aria-label={`${p.text} erledigt`}
                  onClick={() => save({ ...plan, priorities: plan.priorities.map((x) => (x.id === p.id ? { ...x, done: !x.done } : x)) })}
                  className={cx('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border', p.done ? 'border-ink bg-ink text-bg' : 'border-line')}
                >
                  {p.done && <Check size={13} />}
                </button>
                <div className="min-w-0 flex-1">
                  <div className={cx('text-sm', p.done && 'text-faint line-through')}>{p.text}</div>
                  {g && <div className="text-xs text-faint">{g.title}</div>}
                </div>
                {!p.done && !editable && <span className="text-xs text-warn">nicht erreicht</span>}
                <IconButton
                  label="Entfernen"
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100"
                  onClick={() => save({ ...plan, priorities: plan.priorities.filter((x) => x.id !== p.id) })}
                >
                  <Trash2 size={14} />
                </IconButton>
              </li>
            );
          })}
        </ul>
      )}
      {editable && !full && (
        <form
          className="mt-3 grid gap-2 sm:grid-cols-[1fr_10rem_auto]"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!text.trim()) return;
            await save({ ...plan, priorities: [...plan.priorities, { id: uid(), text: text.trim(), done: false, goalId: goalId || null }] });
            setText('');
            setGoalId('');
          }}
        >
          <input className="input" placeholder="Neue Priorität" value={text} onChange={(e) => setText(e.target.value)} aria-label="Neue Wochenpriorität" />
          <select className="input" value={goalId} onChange={(e) => setGoalId(e.target.value)} aria-label="Ziel">
            <option value="">— Ziel —</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
          <Button type="submit" disabled={!text.trim()}>
            <Plus size={14} />
          </Button>
        </form>
      )}
    </Card>
  );
}
