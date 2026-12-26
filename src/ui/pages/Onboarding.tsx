import { Check, Cloud } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SUGGESTED_AREAS } from '../../domain/defaults';
import { useStore } from '../../state/store';
import { AreaBadge } from '../components/icons';
import { SyncPanel } from '../components/SyncPanel';
import { useSync } from '../../state/sync';
import { Button, cx } from '../components/ui';

/** Ersteinrichtung: Vorschläge auswählen – alles ist später frei änderbar. */
export function Onboarding() {
  const { data, completeOnboarding, updateSettings } = useStore();
  const sync = useSync();
  const [showSync, setShowSync] = useState(false);
  const [synced, setSynced] = useState(false);

  // Zweites Gerät: Nach dem ersten Sync mit vorhandenen Daten direkt ins Cockpit.
  useEffect(() => {
    if (synced && data.areas.length > 0) void updateSettings({ onboarded: true });
  }, [synced, data.areas.length, updateSettings]);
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
        sortieren, archivieren, löschen oder eigene ergänzen. Alle Daten bleiben auf diesem Gerät – optional synchronisiert über deine eigene Dropbox.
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

      {sync.available && (
        <section className="mt-10 rounded-xl border border-line bg-surface p-5">
          <button type="button" className="flex w-full items-center gap-3 text-left" aria-expanded={showSync} onClick={() => setShowSync((v) => !v)}>
            <Cloud size={18} className="text-muted" />
            <span className="flex-1">
              <span className="block text-sm font-medium">Danish OS schon auf einem anderen Gerät?</span>
              <span className="block text-xs text-muted">Mit Dropbox verbinden und deine Daten übernehmen – statt die Bereiche neu anzulegen.</span>
            </span>
          </button>
          {showSync && (
            <div className="mt-5 border-t border-line pt-5">
              <SyncPanel onSynced={() => setSynced(true)} />
              {synced && data.areas.length === 0 && (
                <p className="mt-3 text-xs text-muted">In deiner Dropbox liegen noch keine Daten. Wähle oben deine Bereiche – sie werden ab jetzt synchronisiert.</p>
              )}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
