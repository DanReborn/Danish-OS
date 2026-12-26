import type { SyncDoc } from '../domain/types';
import type { RemoteStore } from './engine';

/**
 * Dropbox-Anbindung ohne Server: OAuth 2 mit PKCE und Code-Eingabe.
 * Der Nutzer bestätigt bei Dropbox und fügt den angezeigten Code in der App ein –
 * das funktioniert zuverlässig auch in iPhone-Home-Screen-Apps.
 * Zugriff nur auf den eigenen App-Ordner (Dropbox/Apps/<App-Name>/).
 * Tokens liegen nur im localStorage dieses Geräts – nie im Backup und nie in der Sync-Datei.
 */

const TOKEN_KEY = 'danish-os:dropbox';
const VERIFIER_KEY = 'danish-os:dropbox-verifier';
const APP_KEY_KEY = 'danish-os:dropbox-app-key';
export const SYNC_PATH = '/danish-os-sync.json';

/** Öffentlicher App-Schlüssel (kein Geheimnis – PKCE benötigt kein Client-Secret). */
export const DEFAULT_APP_KEY: string = import.meta.env.VITE_DROPBOX_APP_KEY ?? '';

interface Tokens {
  refreshToken: string;
  accessToken: string;
  expiresAt: number;
  appKey: string;
  account?: string;
}

export function getAppKey(): string {
  return localStorage.getItem(APP_KEY_KEY) || DEFAULT_APP_KEY;
}
export function setAppKey(key: string) {
  if (key.trim()) localStorage.setItem(APP_KEY_KEY, key.trim());
  else localStorage.removeItem(APP_KEY_KEY);
}

function loadTokens(): Tokens | null {
  try {
    return JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null');
  } catch {
    return null;
  }
}
const saveTokens = (t: Tokens) => localStorage.setItem(TOKEN_KEY, JSON.stringify(t));

export const isConnected = () => !!loadTokens()?.refreshToken;
export const connectedAccount = () => loadTokens()?.account ?? null;

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

/** Schritt 1: Autorisierungs-URL erzeugen (öffnet Dropbox in neuem Tab). */
export async function startAuth(): Promise<string> {
  const appKey = getAppKey();
  if (!appKey) throw new Error('Kein Dropbox-App-Schlüssel konfiguriert.');
  // Vorhandenen Verifier wiederverwenden: iOS kann die App beim Wechsel zu Dropbox neu laden.
  const verifier = localStorage.getItem(VERIFIER_KEY) ?? b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  localStorage.setItem(VERIFIER_KEY, verifier);
  const q = new URLSearchParams({
    client_id: appKey,
    response_type: 'code',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    token_access_type: 'offline',
  });
  return `https://www.dropbox.com/oauth2/authorize?${q}`;
}

/** Schritt 2: Den von Dropbox angezeigten Code gegen dauerhafte Zugangsdaten tauschen. */
export async function finishAuth(code: string): Promise<void> {
  const verifier = localStorage.getItem(VERIFIER_KEY);
  if (!verifier) throw new Error('Bitte zuerst „Bei Dropbox anmelden“ tippen.');
  const appKey = getAppKey();
  const res = await fetch('https://api.dropboxapi.com/oauth2/token', {
    method: 'POST',
    body: new URLSearchParams({ code: code.trim(), grant_type: 'authorization_code', client_id: appKey, code_verifier: verifier }),
  });
  if (!res.ok) throw new Error('Der Code ist ungültig oder abgelaufen. Bitte erneut anmelden.');
  const j = await res.json();
  localStorage.removeItem(VERIFIER_KEY);
  const tokens: Tokens = { refreshToken: j.refresh_token, accessToken: j.access_token, expiresAt: Date.now() + (j.expires_in - 60) * 1000, appKey };
  saveTokens(tokens);
  try {
    const acc = await rpc('users/get_current_account', null);
    saveTokens({ ...tokens, account: acc.email ?? acc.name?.display_name });
  } catch {
    /* Kontoname ist optional */
  }
}

export async function disconnect() {
  const t = loadTokens();
  localStorage.removeItem(TOKEN_KEY);
  if (t) await fetch('https://api.dropboxapi.com/2/auth/token/revoke', { method: 'POST', headers: { Authorization: `Bearer ${t.accessToken}` } }).catch(() => undefined);
}

async function accessToken(): Promise<string> {
  const t = loadTokens();
  if (!t) throw new Error('Nicht mit Dropbox verbunden.');
  if (Date.now() < t.expiresAt) return t.accessToken;
  const res = await fetch('https://api.dropboxapi.com/oauth2/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.refreshToken, client_id: t.appKey }),
  });
  if (res.status === 400 || res.status === 401) {
    localStorage.removeItem(TOKEN_KEY);
    throw new Error('Die Dropbox-Verbindung wurde widerrufen. Bitte neu verbinden.');
  }
  if (!res.ok) throw new Error(`Dropbox nicht erreichbar (${res.status}).`);
  const j = await res.json();
  saveTokens({ ...t, accessToken: j.access_token, expiresAt: Date.now() + (j.expires_in - 60) * 1000 });
  return j.access_token;
}

async function rpc(endpoint: string, body: unknown) {
  const res = await fetch(`https://api.dropboxapi.com/2/${endpoint}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw Object.assign(new Error(`Dropbox-Fehler ${res.status}: ${text.slice(0, 200)}`), { status: res.status, body: text });
  return JSON.parse(text);
}

export const dropboxRemote: RemoteStore = {
  async read() {
    let meta: { rev: string };
    try {
      meta = await rpc('files/get_metadata', { path: SYNC_PATH });
    } catch (e) {
      const err = e as { status?: number; body?: string };
      if (err.status === 409 && err.body?.includes('not_found')) return null;
      throw e;
    }
    const res = await fetch('https://content.dropboxapi.com/2/files/download', {
      method: 'POST',
      headers: { Authorization: `Bearer ${await accessToken()}`, 'Dropbox-API-Arg': JSON.stringify({ path: `rev:${meta.rev}` }) },
    });
    if (!res.ok) throw new Error(`Download fehlgeschlagen (${res.status}).`);
    return { raw: JSON.parse(await res.text()), rev: meta.rev };
  },

  async write(doc: SyncDoc, rev: string | null) {
    const res = await fetch('https://content.dropboxapi.com/2/files/upload', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${await accessToken()}`,
        'Content-Type': 'application/octet-stream',
        'Dropbox-API-Arg': JSON.stringify({
          path: SYNC_PATH,
          mode: rev ? { '.tag': 'update', update: rev } : { '.tag': 'add' },
          autorename: false,
          mute: true,
        }),
      },
      body: new TextEncoder().encode(JSON.stringify(doc)),
    });
    if (res.status === 409) return 'conflict';
    if (!res.ok) throw new Error(`Upload fehlgeschlagen (${res.status}).`);
    return 'ok';
  },
};
