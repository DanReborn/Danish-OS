import { Check } from 'lucide-react';
import { useState } from 'react';
import { SUGGESTED_AREAS } from '../../domain/defaults';
import { useStore } from '../../state/store';
import { AreaBadge } from '../components/icons';
import { Button, cx } from '../components/ui';

/** Ersteinrichtung: Vorschläge auswählen – alles ist später frei änderbar. */
export function Onboarding() {
  const { completeOnboarding } = useStore();
  const [selected, setSelected] = useState<Set<string>>(() => new Set(SUGGESTED_AREAS.map((a) => a.name)));
  const [busy, setBusy] = useState(false);

  const toggle = (n: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });

  return (
    <main className="mx-auto flex min-h-full max-w-3xl flex-col justify-center px-6 py-12">
      <p className="label-caps">Willkommen bei Danish OS</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Dein persönliches Management-Cockpit</h1>
      <p className="mt-3 max-w-xl text-muted">
        Wähle die Lebensbereiche, die du steuern möchtest. Das sind nur Vorschläge – du kannst sie jederzeit umbenennen, umfärben,
        sortieren, archivieren, löschen oder eigene ergänzen. Alle Daten bleiben ausschließlich auf diesem Gerät.
      </p>

      <ul className="mt-8 grid gap-2 sm:grid-cols-2">
        {SUGGESTED_AREAS.map((a) => {
          const on = selected.has(a.name);
          return (
            <li key={a.name}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggle(a.name)}
                className={cx(
                  'flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors',
                  on ? 'border-ink bg-surface' : 'border-line bg-transparent text-muted hover:bg-surface',
                )}
              >
                <AreaBadge color={a.color} icon={a.icon} />
                <span className="flex-1 font-medium">{a.name}</span>
                <span className={cx('flex h-5 w-5 items-center justify-center rounded-md border', on ? 'border-ink bg-ink text-bg' : 'border-line')}>
                  {on && <Check size={13} />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Button
          variant="primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await completeOnboarding(SUGGESTED_AREAS.map((a) => a.name).filter((n) => selected.has(n)));
          }}
        >
          {selected.size ? `${selected.size} Bereiche übernehmen` : 'Ohne Bereiche starten'}
        </Button>
        <span className="text-xs text-faint">Du kannst ein Backup auch später unter Einstellungen importieren.</span>
      </div>
    </main>
  );
}
