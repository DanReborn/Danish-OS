import { Check } from 'lucide-react';
import { fmtNumber } from '../../domain/dates';
import type { Progress } from '../../domain/progress';
import { cx } from './ui';

export function ProgressBar({ ratio, color, label }: { ratio: number; color?: string; label: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-1.5 w-full overflow-hidden rounded-full bg-track"
    >
      <div className="h-full rounded-full transition-[width]" style={{ width: `${pct}%`, background: color ?? 'var(--ink)' }} />
    </div>
  );
}

/**
 * Rundinstrument im Cockpit-Stil (270°-Skala mit Zeiger).
 * Wird nur mit echten Verhältniswerten gefüttert.
 */
export function Gauge({
  ratio,
  center,
  caption,
  size = 132,
  color,
}: {
  ratio: number;
  center: string;
  caption?: string;
  size?: number;
  color?: string;
}) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const arc = c * 0.75;
  const clamped = Math.max(0, Math.min(1, ratio));
  const angle = -225 + 270 * clamped; // SVG-Rotation des Zeigers
  return (
    <figure className="flex flex-col items-center" aria-label={`${caption ?? ''} ${center}`}>
      <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden>
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="var(--track)"
          strokeWidth="6"
          strokeDasharray={`${arc} ${c}`}
          strokeLinecap="round"
          transform="rotate(135 60 60)"
        />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke={color ?? 'var(--ink)'}
          strokeWidth="6"
          strokeDasharray={`${arc * clamped} ${c}`}
          strokeLinecap="round"
          transform="rotate(135 60 60)"
        />
        {Array.from({ length: 11 }, (_, i) => {
          const a = ((135 + i * 27) * Math.PI) / 180;
          return (
            <line
              key={i}
              x1={60 + Math.cos(a) * 41}
              y1={60 + Math.sin(a) * 41}
              x2={60 + Math.cos(a) * (i % 5 === 0 ? 35 : 38)}
              y2={60 + Math.sin(a) * (i % 5 === 0 ? 35 : 38)}
              stroke="var(--faint)"
              strokeWidth="1"
            />
          );
        })}
        <g transform={`rotate(${angle + 90} 60 60)`}>
          <line x1="60" y1="60" x2="60" y2="24" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
        </g>
        <circle cx="60" cy="60" r="3.5" fill="var(--accent)" />
        <text x="60" y="88" textAnchor="middle" fontSize="15" fontWeight="600" fill="var(--ink)" className="num">
          {center}
        </text>
      </svg>
      {caption && <figcaption className="-mt-2 text-xs text-muted">{caption}</figcaption>}
    </figure>
  );
}

const fmtVal = (n: number) => fmtNumber(n, 1);

/** Darstellung des Zielfortschritts je nach Zieltyp – ohne künstliche Prozentzahlen. */
export function ProgressView({ progress, color, compact }: { progress: Progress; color?: string; compact?: boolean }) {
  if (progress.kind === 'binary') {
    return (
      <span
        className={cx(
          'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium',
          progress.done ? 'bg-ok/15 text-ok' : 'bg-surface-2 text-muted',
        )}
      >
        {progress.done && <Check size={12} />}
        {progress.done ? 'Erledigt' : 'Offen'}
      </span>
    );
  }
  if (progress.kind === 'none') {
    return (
      <span className="text-xs text-muted">
        {progress.current != null && progress.current !== 0 ? (
          <span className="num">
            {fmtVal(progress.current)} {progress.unit}
          </span>
        ) : (
          'Kein messbarer Zielwert'
        )}
      </span>
    );
  }
  return (
    <div className={cx('w-full', compact ? 'space-y-1' : 'space-y-1.5')}>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="num text-muted">
          {fmtVal(progress.current)} / {fmtVal(progress.target)} {progress.unit}
        </span>
        <span className="num font-semibold">{progress.percent} %</span>
      </div>
      <ProgressBar ratio={progress.ratio} color={color} label={`Fortschritt ${progress.percent} Prozent`} />
    </div>
  );
}
