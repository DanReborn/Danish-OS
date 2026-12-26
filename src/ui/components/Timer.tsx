import { Play, Square, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fmtMinutes } from '../../domain/dates';
import { activeAreas, currentGoals } from '../../domain/selectors';
import { useStore } from '../../state/store';
import { useFeedback } from './feedback';
import { Button, IconButton } from './ui';

export function useElapsed(startedAt?: string | null) {
  const [nowMs, setNow] = useState(Date.now());
  useEffect(() => {
    if (!startedAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [startedAt]);
  return startedAt ? Math.max(0, nowMs - new Date(startedAt).getTime()) : 0;
}

export const fmtClock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
};

/** Start-Stopp-Timer. Läuft über Neuladen hinweg weiter (Startzeit liegt in IndexedDB). */
export function TimerPanel() {
  const { data, startTimer, stopTimer, cancelTimer } = useStore();
  const { toast, confirm } = useFeedback();
  const timer = data.settings.timer;
  const elapsed = useElapsed(timer?.startedAt);
  const areas = activeAreas(data.areas);
  const [areaId, setAreaId] = useState('');
  const [goalId, setGoalId] = useState('');
  const [note, setNote] = useState('');
  const effectiveArea = areas.some((a) => a.id === areaId) ? areaId : (areas[0]?.id ?? '');
  const goals = currentGoals(data).filter((g) => g.areaId === effectiveArea);

  if (timer) {
    const area = data.areas.find((a) => a.id === timer.areaId);
    const goal = data.goals.find((g) => g.id === timer.goalId);
    return (
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-3">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-50" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-accent" />
          </span>
          <span className="num font-mono text-2xl font-semibold tracking-tight" aria-live="off">
            {fmtClock(elapsed)}
          </span>
        </div>
        <div className="min-w-0 flex-1 text-sm">
          <div className="truncate font-medium">{area?.name ?? 'Unbekannter Bereich'}</div>
          <div className="truncate text-xs text-muted">{[goal?.title, timer.note].filter(Boolean).join(' · ') || 'ohne Ziel'}</div>
        </div>
        <Button
          variant="primary"
          onClick={async () => {
            const act = await stopTimer();
            if (act) toast(`${fmtMinutes(act.durationMinutes)} erfasst`);
          }}
        >
          <Square size={14} /> Stopp
        </Button>
        <IconButton
          label="Timer verwerfen"
          onClick={async () => {
            if (await confirm({ title: 'Timer verwerfen?', message: 'Die laufende Zeit wird nicht gespeichert.', confirmLabel: 'Verwerfen', danger: true }))
              await cancelTimer();
          }}
        >
          <X size={16} />
        </IconButton>
      </div>
    );
  }

  if (areas.length === 0) return <p className="text-sm text-muted">Lege zuerst einen Lebensbereich an.</p>;

  return (
    <div className="@container">
    <form
      className="grid grid-cols-2 gap-2 @xl:grid-cols-[1fr_1fr_1fr_auto]"
      onSubmit={async (e) => {
        e.preventDefault();
        await startTimer({ areaId: effectiveArea, goalId: goalId || null, note });
        setNote('');
      }}
    >
      <select aria-label="Bereich" className="input" value={effectiveArea} onChange={(e) => { setAreaId(e.target.value); setGoalId(''); }}>
        {areas.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
      <select aria-label="Ziel" className="input" value={goalId} onChange={(e) => setGoalId(e.target.value)}>
        <option value="">— ohne Ziel —</option>
        {goals.map((g) => (
          <option key={g.id} value={g.id}>
            {g.title}
          </option>
        ))}
      </select>
      <input aria-label="Notiz" className="input" placeholder="Notiz (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      <Button variant="primary" type="submit">
        <Play size={14} /> Start
      </Button>
    </form>
    </div>
  );
}
