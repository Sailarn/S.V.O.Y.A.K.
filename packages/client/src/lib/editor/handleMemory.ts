import type { PackHandle } from '@/lib/editor/fileAccess';
import { settle } from '@/lib/idb';

/** Which file each working copy was opened from, kept so a recovered pack can still be
 *  saved back to it. Chrome lets file handles be stored in IndexedDB, nowhere else. */
export interface HandleMemory {
  remember(id: string, handle: PackHandle): Promise<void>;
  recall(id: string): Promise<PackHandle | null>;
  forget(id: string): Promise<void>;
}

const DATABASE = 'svoyak-editor';
const STORE = 'handles';

async function openStore(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  const opening = indexedDB.open(DATABASE, 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
  const database = await settle(opening);
  return database.transaction(STORE, mode).objectStore(STORE);
}

function isPackHandle(value: unknown): value is PackHandle {
  return typeof FileSystemFileHandle !== 'undefined' && value instanceof FileSystemFileHandle;
}

/** Storage can be refused: then a recovered pack saves via Save as. */
export const handleMemory: HandleMemory = {
  remember: async (id, handle) => {
    try {
      await settle((await openStore('readwrite')).put(handle, id));
    } catch {
      // Not kept: a recovered pack will ask where to save.
    }
  },
  recall: async (id) => {
    try {
      const found: unknown = await settle((await openStore('readonly')).get(id));
      return isPackHandle(found) ? found : null;
    } catch {
      return null;
    }
  },
  forget: async (id) => {
    try {
      await settle((await openStore('readwrite')).delete(id));
    } catch {
      // Nothing kept, nothing to forget.
    }
  },
};
