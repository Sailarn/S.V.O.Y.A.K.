import { type CustomSoundId, MAX_OWN_SOUNDS, MAX_SOUND_BYTES } from '@svoyak/protocol';
import { create } from 'zustand';
import { type SoundRefusal, SoundRefused, soundOnServer, uploadSound } from '@/net/sounds';

/** A host's own sound (D-90), kept in this browser for every game they host from it. */
export interface OwnSound {
  id: CustomSoundId;
  name: string;
  file: Blob;
  addedAt: number;
}

/** Why a file cannot join the host's sounds before it is even sent, or null when it can. */
export function refusalOf(file: { size: number }, count: number): SoundRefusal | null {
  if (count >= MAX_OWN_SOUNDS) return 'tooMany';
  if (file.size > MAX_SOUND_BYTES) return 'tooLarge';
  return null;
}

/** The name a sound goes by: its file's, without the extension. */
export function nameOf(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '') || fileName;
}

// The browser's own database: a sound is too big for localStorage. Like any storage, it can
// be missing or refused (private mode) — then the sounds last as long as the page does.
const DATABASE = 'svoyak';
const STORE = 'ownSounds';

function settle<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function openStore(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  const opening = indexedDB.open(DATABASE, 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore(STORE, { keyPath: 'id' });
  const database = await settle(opening);
  return database.transaction(STORE, mode).objectStore(STORE);
}

async function readSaved(): Promise<OwnSound[]> {
  try {
    const saved = await settle((await openStore('readonly')).getAll() as IDBRequest<OwnSound[]>);
    return saved.sort((first, second) => first.addedAt - second.addedAt);
  } catch {
    return [];
  }
}

async function save(sound: OwnSound): Promise<void> {
  try {
    await settle((await openStore('readwrite')).put(sound));
  } catch {
    // Not kept past this page, but usable in it.
  }
}

async function forget(id: CustomSoundId): Promise<void> {
  try {
    await settle((await openStore('readwrite')).delete(id));
  } catch {
    // Nothing kept, nothing to forget.
  }
}

interface OwnSoundsState {
  sounds: OwnSound[];
  /** Adds a file to the host's sounds: sent to the server, kept here. Hands back why not, if
   *  it could not be added. */
  add: (file: File) => Promise<SoundRefusal | null>;
  remove: (id: CustomSoundId) => void;
  /** Sends the sound again if the server has lost it — its store wiped, another server. */
  ensureOnServer: (id: CustomSoundId) => void;
}

export const useOwnSounds = create<OwnSoundsState>((set, get) => {
  if (typeof indexedDB !== 'undefined') {
    void readSaved().then((saved) => set({ sounds: saved }));
  }
  return {
    sounds: [],
    add: async (file) => {
      const refusal = refusalOf(file, get().sounds.length);
      if (refusal) return refusal;
      try {
        const id = await uploadSound(file);
        if (get().sounds.some((sound) => sound.id === id)) return null;
        const sound: OwnSound = { id, name: nameOf(file.name), file, addedAt: Date.now() };
        set({ sounds: [...get().sounds, sound] });
        await save(sound);
        return null;
      } catch (error) {
        return error instanceof SoundRefused ? error.reason : 'failed';
      }
    },
    remove: (id) => {
      set({ sounds: get().sounds.filter((sound) => sound.id !== id) });
      void forget(id);
    },
    ensureOnServer: (id) => {
      const sound = get().sounds.find((own) => own.id === id);
      if (!sound) return;
      void soundOnServer(id).then((present) => {
        if (!present) void uploadSound(sound.file).catch(() => undefined);
      });
    },
  };
});
