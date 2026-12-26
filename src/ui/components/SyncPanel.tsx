import { Cloud, CloudOff, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getAppKey, setAppKey } from '../../sync/dropbox';
import { useSync, type SyncStatus } from '../../state/sync';
import { Button, Field, cx } from './ui';

export function fmtAgo(t: number | null): string {
  if (!t) return 'noch nie';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'gerade eben';
  if (s < 3600) return `vor ${Math.round(s / 60)} min`;
  if (s < 86400) return `vor ${Math.round(s / 3600)} h`;
  return new Date(t).toLocaleDateString('de-DE');
}

const STATUS: Record<SyncStatus, string> = {
  off: 'Nicht verbunden',
  idle: 'Synchronisiert',
  syncing: 'Synchronisiere …',
  offline: 'Offline – wird nachgeholt',
  error: 'Fehler',
};

/** Dropbox verbinden / Status anzeigen. onSynced: nach erfolgreichem Erst-Sync (z. B. im Onboarding). */
export function SyncPanel({ onSynced }: { onSynced?: () => void }) {
  const sync = useSync();
  const [url, setUrl] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [appKey, setKey] = useState(getAppKey());
  const [confirmOff, setConfirmOff] = useState(false);

  useEffect(() => {
    if (!sync.available || sync.connected || !appKey) return;
    sync.startConnect().then(setUrl, (e) => setMsg(String(e.message ?? e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sync.available, sync.connected, appKey]);

  if (!sync.available) {
    return (
      <p className="text-sm text-muted">
        In der Offline-Mac-App ist keine Synchronisation möglich. Nutze dafür die Web-App (auch installierbar in Safari über „Ablage → Zum Dock hinzufügen“).
      </p>
    );
  }

  if (sync.connected) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <StatusIcon status={sync.status} />
          <div className="min-w-0 flex-1 text-sm">
            <div className="font-medium">
              {STATUS[sync.status]}
              {sync.status === 'idle' && <span className="font-normal text-muted"> · {fmtAgo(sync.lastSync)}</span>}
            </div>
            <div className="truncate text-xs text-faint">Dropbox{sync.account ? ` · ${sync.account}` : ''} · Datei: Apps/…/danish-os-sync.json</div>
            {sync.error && (
              <p role="alert" className="mt-1 text-xs text-accent">
                {sync.error}
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="primary" disabled={sync.status === 'syncing'} onClick={() => sync.syncNow().then((ok) => ok && onSynced?.())}>
            <RefreshCw size={14} /> Jetzt synchronisieren
          </Button>
          {!confirmOff ? (
            <Button size="sm" variant="ghost" onClick={() => setConfirmOff(true)}>
              Trennen
            </Button>
          ) : (
            <Button size="sm" variant="danger" onClick={() => sync.disconnect().then(() => setConfirmOff(false))}>
              Wirklich trennen? (Daten bleiben erhalten)
            </Button>
          )}
        </div>
        <p className="text-xs text-faint">
          Synchronisiert automatisch beim Öffnen, nach Änderungen und alle 2 Minuten. Einstellungen wie Theme und Widgets bleiben pro Gerät.
        </p>
      </div>
    );
  }

  const connect = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await sync.finishConnect(code);
      setCode('');
      if (await sync.syncNow()) onSynced?.();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 text-sm">
      {!getAppKey() || !appKey ? (
        <Field label="Dropbox-App-Schlüssel (App key)" hint="Einmalig aus der Dropbox App Console. Siehe Anleitung in der README.">
          <div className="flex gap-2">
            <input className="input" value={appKey} onChange={(e) => setKey(e.target.value)} placeholder="z. B. abcd1234efgh567" />
            <Button onClick={() => setAppKey(appKey)} disabled={!appKey.trim()}>
              Übernehmen
            </Button>
          </div>
        </Field>
      ) : (
        <>
          <ol className="space-y-3">
            <li className="flex gap-3">
              <Step n={1} />
              <div className="flex-1">
                <p>Bei Dropbox anmelden und „Zulassen“ tippen.</p>
                <a
                  href={url ?? '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-disabled={!url}
                  className={cx(
                    'mt-2 inline-flex h-10 items-center gap-1.5 rounded-lg bg-ink px-4 text-sm font-medium text-bg',
                    !url && 'pointer-events-none opacity-40',
                  )}
                >
                  Bei Dropbox anmelden <ExternalLink size={14} />
                </a>
              </div>
            </li>
            <li className="flex gap-3">
              <Step n={2} />
              <div className="flex-1">
                <p>Den angezeigten Code kopieren, hierher zurückkehren und einfügen.</p>
                <div className="mt-2 flex gap-2">
                  <input
                    className="input"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Code von Dropbox"
                    aria-label="Code von Dropbox"
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                  />
                  <Button variant="primary" disabled={!code.trim() || busy} onClick={connect}>
                    {busy ? <Loader2 size={14} className="animate-spin" /> : 'Verbinden'}
                  </Button>
                </div>
              </div>
            </li>
          </ol>
          <p className="text-xs text-faint">
            Danish OS erhält nur Zugriff auf seinen eigenen Ordner „Dropbox/Apps/…“. Auf jedem Gerät einmalig verbinden – danach läuft alles automatisch.
          </p>
        </>
      )}
      {msg && (
        <p role="alert" className="text-xs text-accent">
          {msg}
        </p>
      )}
    </div>
  );
}

function Step({ n }: { n: number }) {
  return <span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line text-xs font-semibold">{n}</span>;
}

function StatusIcon({ status }: { status: SyncStatus }) {
  if (status === 'syncing') return <Loader2 size={18} className="mt-0.5 animate-spin text-muted" />;
  if (status === 'error' || status === 'offline') return <CloudOff size={18} className={cx('mt-0.5', status === 'error' ? 'text-accent' : 'text-warn')} />;
  return <Cloud size={18} className="mt-0.5 text-ok" />;
}

/** Kompakte Statuszeile für die Sidebar. */
export function SyncIndicator() {
  const sync = useSync();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  if (!sync.available || !sync.connected) return null;
  return (
    <a href="#/settings" className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-muted hover:text-ink">
      <StatusIcon status={sync.status} />
      <span className="truncate">
        {STATUS[sync.status]}
        {sync.status === 'idle' ? ` · ${fmtAgo(sync.lastSync)}` : ''}
      </span>
    </a>
  );
}
