import type { Repository } from '../data/repository';
import { buildSyncDoc, parseSyncDoc, sameSyncContent } from '../domain/sync';
import type { SyncDoc } from '../domain/types';

/** Abstraktion eines Cloud-Speichers für genau eine Sync-Datei (Dropbox, später ggf. weitere). */
export interface RemoteStore {
  /** null = noch keine Sync-Datei vorhanden */
  read(): Promise<{ raw: unknown; rev: string } | null>;
  /** Schreibt nur, wenn die Datei seit dem Lesen unverändert ist (rev). Sonst 'conflict'. */
  write(doc: SyncDoc, rev: string | null): Promise<'ok' | 'conflict'>;
}

export interface SyncResult {
  changedLocal: boolean;
  uploaded: boolean;
}

/**
 * Ein Synchronisationsdurchlauf: herunterladen → lokal zusammenführen → hochladen.
 * Hat ein anderes Gerät zwischenzeitlich geschrieben, wird der Durchlauf wiederholt.
 */
export async function syncOnce(repo: Repository, remote: RemoteStore, maxAttempts = 4): Promise<SyncResult> {
  let changedLocal = false;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const current = await remote.read();
    let remoteDoc: SyncDoc | null = null;
    if (current) {
      const parsed = parseSyncDoc(current.raw);
      if (!parsed.ok) throw new Error(`Sync-Datei in der Cloud ist ungültig: ${parsed.errors[0]}`);
      remoteDoc = parsed.doc;
    }
    const merged = await repo.applyMerge(remoteDoc?.data ?? null, remoteDoc?.tombstones ?? []);
    changedLocal ||= merged.changed;
    const doc = buildSyncDoc(merged.data, merged.tombstones);
    if (remoteDoc && sameSyncContent(remoteDoc, doc)) return { changedLocal, uploaded: false };
    if ((await remote.write(doc, current?.rev ?? null)) === 'ok') return { changedLocal, uploaded: true };
  }
  throw new Error('Synchronisation fehlgeschlagen: Ein anderes Gerät schreibt gerade. Bitte gleich erneut versuchen.');
}
