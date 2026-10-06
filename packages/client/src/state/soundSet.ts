import {
  audioKindOf,
  MAX_OWN_SOUNDS,
  MAX_SOUND_BYTES,
  MAX_SOUND_SET_BYTES,
  SOUND_MOMENTS,
  type SoundMoment,
} from '@svoyak/protocol';
import { create } from 'zustand';
import {
  type ImportRefusal,
  packSoundSet,
  type UnpackedSet,
  unpackSoundSet,
} from '@/lib/sound/soundSetFile';

/** One of the sounds a device holds (D-103), under an id of its own. */
export interface DeviceSound {
  id: string;
  name: string;
  file: Blob;
  addedAt: number;
}

/** What the device's set plays where (D-103): a sound per moment of the game, and the
 *  music in the menus — each one of its sounds, by id, or none. */
export interface SoundSetConfig {
  moments: Record<SoundMoment, string | null>;
  menuMusic: string | null;
}

/** Why a file cannot join the set. */
export type SoundRefusal = 'tooLarge' | 'notAudio' | 'tooMany' | 'setFull' | 'failed';

export const EMPTY_CONFIG: SoundSetConfig = {
  moments: Object.fromEntries(SOUND_MOMENTS.map((moment) => [moment, null])) as Record<
    SoundMoment,
    null
  >,
  menuMusic: null,
};

const CONFIG_KEY = 'svoyak.soundSet';

/** The set's config as saved on this device — anything unreadable, or a moment the game no
 *  longer has, is left out rather than trusted. */
export function readConfig(storage: Pick<Storage, 'getItem'>): SoundSetConfig {
  try {
    const raw = storage.getItem(CONFIG_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<Record<keyof SoundSetConfig, unknown>>) : {};
    const moments = (parsed.moments ?? {}) as Partial<Record<SoundMoment, unknown>>;
    const idOrNull = (value: unknown) => (typeof value === 'string' ? value : null);
    return {
      moments: Object.fromEntries(
        SOUND_MOMENTS.map((moment) => [moment, idOrNull(moments[moment])]),
      ) as Record<SoundMoment, string | null>,
      menuMusic: idOrNull(parsed.menuMusic),
    };
  } catch {
    return EMPTY_CONFIG;
  }
}

function saveConfig(config: SoundSetConfig): void {
  try {
    window.localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Not kept past this page, but it plays in it.
  }
}

/** The config with every use of one sound taken out — the sound is gone. */
export function withoutSound(config: SoundSetConfig, id: string): SoundSetConfig {
  return {
    moments: Object.fromEntries(
      SOUND_MOMENTS.map((moment) => [
        moment,
        config.moments[moment] === id ? null : config.moments[moment],
      ]),
    ) as Record<SoundMoment, string | null>,
    menuMusic: config.menuMusic === id ? null : config.menuMusic,
  };
}

/** Why a file cannot join a set holding `sounds`, before its bytes are even read — or null
 *  when it can. */
export function refusalOf(
  file: { size: number },
  sounds: { file: { size: number } }[],
): SoundRefusal | null {
  if (sounds.length >= MAX_OWN_SOUNDS) return 'tooMany';
  if (file.size > MAX_SOUND_BYTES) return 'tooLarge';
  const held = sounds.reduce((total, sound) => total + sound.file.size, 0);
  if (held + file.size > MAX_SOUND_SET_BYTES) return 'setFull';
  return null;
}

/** The name a sound goes by: its file's, without the extension. */
export function nameOf(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '') || fileName;
}

/** A fresh id for a sound on this device. `getRandomValues` works on any page, unlike the
 *  browser's hashing, which a page opened over the local network may not have. */
function newSoundId(): string {
  const random = crypto.getRandomValues(new Uint8Array(16));
  return [...random].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Whether two files hold exactly the same bytes — the same sound added twice. */
export function sameBytes(left: Uint8Array, right: Uint8Array): boolean {
  return left.length === right.length && left.every((byte, index) => byte === right[index]);
}

// The device's own database: sounds are too big for localStorage. Like any storage, it can
// be missing or refused (private mode) — then the set lasts as long as the page does.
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

async function readSounds(): Promise<DeviceSound[]> {
  try {
    const saved = await settle((await openStore('readonly')).getAll() as IDBRequest<DeviceSound[]>);
    return saved.sort((first, second) => first.addedAt - second.addedAt);
  } catch {
    return [];
  }
}

async function keep(sound: DeviceSound): Promise<void> {
  try {
    await settle((await openStore('readwrite')).put(sound));
  } catch {
    // Not kept past this page, but usable in it.
  }
}

async function forget(id: string): Promise<void> {
  try {
    await settle((await openStore('readwrite')).delete(id));
  } catch {
    // Nothing kept, nothing to forget.
  }
}

interface SoundSetState {
  sounds: DeviceSound[];
  config: SoundSetConfig;
  /** Adds a file to the set, checked for being audio by its own bytes; the same file twice
   *  is kept once. Hands back why not, if it could not be added. */
  add: (file: File) => Promise<SoundRefusal | null>;
  /** Takes a sound out of the set, and out of every moment it played for. */
  remove: (id: string) => void;
  setMoment: (moment: SoundMoment, id: string | null) => void;
  setMenuMusic: (id: string | null) => void;
  /** The whole set as one zip, to keep or to share (D-103). */
  exportSet: () => Promise<Uint8Array>;
  /** Takes in a set from a zip: its sounds join this device's (one already here is kept
   *  once), and its config replaces this one. Nothing changes when the file is refused. */
  importSet: (file: File) => Promise<ImportRefusal | 'failed' | null>;
}

const bytesOf = async (file: Blob) => new Uint8Array(await file.arrayBuffer());

/** The device's own sound set (D-103): its sounds and what each moment plays. It outlives
 *  every room; a game starts from it, and a change made in one is kept for the next. */
export const useSoundSet = create<SoundSetState>((set, get) => {
  if (typeof indexedDB !== 'undefined') {
    void readSounds().then((sounds) => set({ sounds }));
  }
  const configure = (config: SoundSetConfig) => {
    saveConfig(config);
    set({ config });
  };

  return {
    sounds: [],
    config: typeof window === 'undefined' ? EMPTY_CONFIG : readConfig(window.localStorage),
    add: async (file) => {
      const refusal = refusalOf(file, get().sounds);
      if (refusal) return refusal;
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (!audioKindOf(bytes)) return 'notAudio';
        for (const sound of get().sounds) {
          if (sound.file.size !== bytes.length) continue;
          if (sameBytes(new Uint8Array(await sound.file.arrayBuffer()), bytes)) return null;
        }
        const sound: DeviceSound = {
          id: newSoundId(),
          name: nameOf(file.name),
          file,
          addedAt: Date.now(),
        };
        set({ sounds: [...get().sounds, sound] });
        await keep(sound);
        return null;
      } catch {
        return 'failed';
      }
    },
    remove: (id) => {
      set({ sounds: get().sounds.filter((sound) => sound.id !== id) });
      configure(withoutSound(get().config, id));
      void forget(id);
    },
    setMoment: (moment, id) =>
      configure({ ...get().config, moments: { ...get().config.moments, [moment]: id } }),
    setMenuMusic: (menuMusic) => configure({ ...get().config, menuMusic }),
    exportSet: async () => {
      const { sounds, config } = get();
      const travelling = await Promise.all(
        sounds.map(async (sound) => ({ name: sound.name, bytes: await bytesOf(sound.file) })),
      );
      const indexOf = (id: string | null) => {
        const index = sounds.findIndex((sound) => sound.id === id);
        return index === -1 ? null : index;
      };
      const set: UnpackedSet = {
        sounds: travelling,
        moments: Object.fromEntries(
          SOUND_MOMENTS.map((moment) => [moment, indexOf(config.moments[moment])]),
        ) as UnpackedSet['moments'],
        menuMusic: indexOf(config.menuMusic),
      };
      return packSoundSet(set);
    },
    importSet: async (file) => {
      try {
        const unpacked = unpackSoundSet(await bytesOf(file));
        if (typeof unpacked === 'string') return unpacked;
        // Every sound already here, and each one added as the set is read: a sound that
        // matches one of them byte for byte is that sound, kept once.
        const known: { id: string; bytes: Uint8Array }[] = await Promise.all(
          get().sounds.map(async (sound) => ({ id: sound.id, bytes: await bytesOf(sound.file) })),
        );
        const added: DeviceSound[] = [];
        const ids = unpacked.sounds.map((incoming) => {
          const same = known.find((sound) => sameBytes(sound.bytes, incoming.bytes));
          if (same) return same.id;
          const sound: DeviceSound = {
            id: newSoundId(),
            name: incoming.name,
            file: new Blob([incoming.bytes.slice()]),
            addedAt: Date.now() + added.length,
          };
          added.push(sound);
          known.push({ id: sound.id, bytes: incoming.bytes });
          return sound.id;
        });
        const all = [...get().sounds, ...added];
        if (all.length > MAX_OWN_SOUNDS) return 'tooMany';
        if (all.reduce((total, sound) => total + sound.file.size, 0) > MAX_SOUND_SET_BYTES) {
          return 'setFull';
        }
        await Promise.all(added.map(keep));
        set({ sounds: all });
        const idAt = (index: number | null) => (index === null ? null : (ids[index] ?? null));
        configure({
          moments: Object.fromEntries(
            SOUND_MOMENTS.map((moment) => [moment, idAt(unpacked.moments[moment])]),
          ) as SoundSetConfig['moments'],
          menuMusic: idAt(unpacked.menuMusic),
        });
        return null;
      } catch {
        return 'failed';
      }
    },
  };
});
