import { settle } from '@/lib/idb';
import type { DeviceSound } from '@/state/soundSetConfig';

// The device's own database: sounds are too big for localStorage. Like any storage, it can
// be missing or refused (private mode) — then the set lasts as long as the page does.
const DATABASE = 'svoyak';
const STORE = 'ownSounds';

async function openStore(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  const opening = indexedDB.open(DATABASE, 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore(STORE, { keyPath: 'id' });
  const database = await settle(opening);
  return database.transaction(STORE, mode).objectStore(STORE);
}

export async function readSounds(): Promise<DeviceSound[]> {
  try {
    const saved = await settle((await openStore('readonly')).getAll() as IDBRequest<DeviceSound[]>);
    return saved.sort((first, second) => first.addedAt - second.addedAt);
  } catch {
    return [];
  }
}

export async function keepSound(sound: DeviceSound): Promise<void> {
  try {
    await settle((await openStore('readwrite')).put(sound));
  } catch {
    // Not kept past this page, but usable in it.
  }
}

export async function forgetSound(id: string): Promise<void> {
  try {
    await settle((await openStore('readwrite')).delete(id));
  } catch {
    // Nothing kept, nothing to forget.
  }
}
