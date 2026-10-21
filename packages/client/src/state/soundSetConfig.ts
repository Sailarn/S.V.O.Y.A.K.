import {
  MAX_OWN_SOUNDS,
  MAX_SOUND_BYTES,
  MAX_SOUND_SET_BYTES,
  SOUND_MOMENTS,
  type SoundMoment,
} from '@svoyak/protocol';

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

export function saveConfig(config: SoundSetConfig): void {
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
export function newSoundId(): string {
  const random = crypto.getRandomValues(new Uint8Array(16));
  return [...random].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Whether two files hold exactly the same bytes — the same sound added twice. */
export function sameBytes(left: Uint8Array, right: Uint8Array): boolean {
  return left.length === right.length && left.every((byte, index) => byte === right[index]);
}
