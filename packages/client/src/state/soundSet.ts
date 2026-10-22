import {
  audioKindOf,
  MAX_OWN_SOUNDS,
  MAX_SOUND_SET_BYTES,
  SOUND_MOMENTS,
  type SoundMoment,
} from '@svoyak/protocol';
import { create } from 'zustand';
import type { ImportRefusal, UnpackedSet } from '@/lib/sound/soundSetFile';
import { forgetSound, keepSound, readSounds } from '@/state/ownSounds';
import {
  type DeviceSound,
  EMPTY_CONFIG,
  nameOf,
  newSoundId,
  readConfig,
  refusalOf,
  type SoundRefusal,
  type SoundSetConfig,
  sameBytes,
  saveConfig,
  withoutSound,
} from '@/state/soundSetConfig';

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
        await keepSound(sound);
        return null;
      } catch {
        return 'failed';
      }
    },
    remove: (id) => {
      set({ sounds: get().sounds.filter((sound) => sound.id !== id) });
      configure(withoutSound(get().config, id));
      void forgetSound(id);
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
      // The zip code loads only when a set is saved or opened, not with the app.
      const { packSoundSet } = await import('@/lib/sound/soundSetFile');
      return packSoundSet(set);
    },
    importSet: async (file) => {
      try {
        const { unpackSoundSet } = await import('@/lib/sound/soundSetFile');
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
        await Promise.all(added.map(keepSound));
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
