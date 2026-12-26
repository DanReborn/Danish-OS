import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { syncOnce } from '../sync/engine';
import * as dropbox from '../sync/dropbox';
import { CHANGE_EVENT, useStore } from './store';

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'offline' | 'error';

export interface SyncState {
  /** Sync ist nur in der Web-/iPhone-App verfügbar, nicht in der Offline-Mac-App. */
  available: boolean;
  connected: boolean;
  account: string | null;
  status: SyncStatus;
  lastSync: number | null;
  error: string | null;
  syncNow(): Promise<boolean>;
  startConnect(): Promise<string>;
  finishConnect(code: string): Promise<void>;
  disconnect(): Promise<void>;
}

const Ctx = createContext<SyncState | null>(null);
const LAST_KEY = 'danish-os:last-sync';
const DEBOUNCE_MS = 4000;
const INTERVAL_MS = 120_000;

export function SyncProvider({ children }: { children: ReactNode }) {
  const { ready, repository, reload } = useStore();
  const available = typeof location !== 'undefined' && location.protocol.startsWith('http');
  const [connected, setConnected] = useState(() => available && dropbox.isConnected());
  const [account, setAccount] = useState(() => dropbox.connectedAccount());
  const [status, setStatus] = useState<SyncStatus>(connected ? 'idle' : 'off');
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<number | null>(() => Number(localStorage.getItem(LAST_KEY)) || null);

  const running = useRef(false);
  const again = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const syncNow = useCallback(async (): Promise<boolean> => {
    if (!repository || !dropbox.isConnected()) return false;
    if (running.current) {
      again.current = true;
      return false;
    }
    if (!navigator.onLine) {
      setStatus('offline');
      return false;
    }
    running.current = true;
    setStatus('syncing');
    try {
      const res = await syncOnce(repository, dropbox.dropboxRemote);
      if (res.changedLocal) await reload();
      const t = Date.now();
      localStorage.setItem(LAST_KEY, String(t));
      setLastSync(t);
      setError(null);
      setStatus('idle');
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      setStatus(navigator.onLine ? 'error' : 'offline');
      if (!dropbox.isConnected()) setConnected(false);
      return false;
    } finally {
      running.current = false;
      if (again.current) {
        again.current = false;
        setTimeout(() => void syncNow(), 500);
      }
    }
  }, [repository, reload]);

  // Auslöser: Start, Rückkehr in die App, wieder online, nach Änderungen (verzögert), regelmäßig
  useEffect(() => {
    if (!ready || !connected) return;
    void syncNow();
    const schedule = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void syncNow(), DEBOUNCE_MS);
    };
    const onVisible = () => document.visibilityState === 'visible' && void syncNow();
    const onOnline = () => void syncNow();
    const interval = setInterval(() => document.visibilityState === 'visible' && void syncNow(), INTERVAL_MS);
    window.addEventListener(CHANGE_EVENT, schedule);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener(CHANGE_EVENT, schedule);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      clearInterval(interval);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [ready, connected, syncNow]);

  const value: SyncState = {
    available,
    connected,
    account,
    status,
    lastSync,
    error,
    syncNow,
    startConnect: dropbox.startAuth,
    finishConnect: async (code) => {
      await dropbox.finishAuth(code);
      setAccount(dropbox.connectedAccount());
      setConnected(true);
      setStatus('idle');
    },
    disconnect: async () => {
      await dropbox.disconnect();
      localStorage.removeItem(LAST_KEY);
      setConnected(false);
      setAccount(null);
      setLastSync(null);
      setError(null);
      setStatus('off');
    },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSync(): SyncState {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSync außerhalb von SyncProvider');
  return s;
}
