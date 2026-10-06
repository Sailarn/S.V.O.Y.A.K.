import {
  audioKindOf,
  MAX_OWN_SOUNDS,
  MAX_SOUND_BYTES,
  MAX_SOUND_SET_BYTES,
  SOUND_MOMENTS,
  SOUND_SET_CONFIG,
  SOUND_SET_FORMAT,
  type SoundMoment,
  SoundSetFile,
} from '@svoyak/protocol';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

/** A sound as it travels: its name and its bytes. */
export interface TravellingSound {
  name: string;
  bytes: Uint8Array;
}

/** A sound set read out of a file: its sounds, and what each moment and the menu music
 *  plays, as an index into them. */
export interface UnpackedSet {
  sounds: TravellingSound[];
  moments: Record<SoundMoment, number | null>;
  menuMusic: number | null;
}

/** Why a file is not a sound set this device will take. */
export type ImportRefusal = 'notASet' | 'notAudio' | 'tooLarge' | 'tooMany' | 'setFull';

const SOUNDS_FOLDER = 'sounds/';
/** What a file name may not hold on any system people unzip to, besides control
 *  characters (below a space), which are dropped separately. */
const UNSAFE_NAME = /[\\/:*?"<>|]+/g;
const FIRST_PRINTABLE = 0x20;

function safeFileName(name: string): string {
  const printable = [...name]
    .map((char) => ((char.codePointAt(0) ?? 0) < FIRST_PRINTABLE ? '_' : char))
    .join('');
  return printable.replace(UNSAFE_NAME, '_').trim().slice(0, LONGEST_NAME);
}
const LONGEST_NAME = 60;

/** A sound's file name in the zip: its own name, made safe, with its kind's extension,
 *  never one already taken. */
function fileNameFor(sound: TravellingSound, taken: Set<string>): string {
  const base = safeFileName(sound.name) || 'sound';
  const extension = audioKindOf(sound.bytes) ?? 'mp3';
  let candidate = `${SOUNDS_FOLDER}${base}.${extension}`;
  for (let copy = 2; taken.has(candidate); copy += 1) {
    candidate = `${SOUNDS_FOLDER}${base}-${copy}.${extension}`;
  }
  taken.add(candidate);
  return candidate;
}

/** A sound set as one zip (D-103): `sound-set.json` and the sounds, named as people read
 *  them. `moments` and `menuMusic` point into `sounds` by index. */
export function packSoundSet(set: UnpackedSet): Uint8Array {
  const taken = new Set<string>();
  const files = set.sounds.map((sound) => fileNameFor(sound, taken));
  const fileAt = (index: number | null) => (index === null ? null : (files[index] ?? null));
  const config: SoundSetFile = {
    format: SOUND_SET_FORMAT,
    sounds: set.sounds.map((sound, index) => ({ file: files[index] ?? '', name: sound.name })),
    moments: Object.fromEntries(
      SOUND_MOMENTS.map((moment) => [moment, fileAt(set.moments[moment])]),
    ),
    menuMusic: fileAt(set.menuMusic),
  };
  return zipSync({
    [SOUND_SET_CONFIG]: strToU8(JSON.stringify(config, null, 2)),
    // Audio is compressed already: stored as it is.
    ...Object.fromEntries(
      set.sounds.map((sound, index) => [files[index] ?? '', [sound.bytes, { level: 0 }]]),
    ),
  });
}

/** A sound set read back from a zip, checked as it is read: a config of the right shape,
 *  every sound present and audio by its own bytes, and within the set's limits — counted
 *  from the zip's own sizes before anything is unpacked. */
export function unpackSoundSet(zip: Uint8Array): UnpackedSet | ImportRefusal {
  let declared = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(zip, {
      filter: (file) => {
        declared += file.originalSize;
        return declared <= MAX_SOUND_SET_BYTES + MAX_SOUND_BYTES;
      },
    });
  } catch {
    return 'notASet';
  }
  if (declared > MAX_SOUND_SET_BYTES + MAX_SOUND_BYTES) return 'setFull';

  const raw = files[SOUND_SET_CONFIG];
  if (!raw) return 'notASet';
  let config: SoundSetFile;
  try {
    const parsed = SoundSetFile.safeParse(JSON.parse(strFromU8(raw)));
    if (!parsed.success) return 'notASet';
    config = parsed.data;
  } catch {
    return 'notASet';
  }
  if (config.sounds.length > MAX_OWN_SOUNDS) return 'tooMany';

  const sounds: TravellingSound[] = [];
  for (const entry of config.sounds) {
    const bytes = files[entry.file];
    if (!bytes || !audioKindOf(bytes)) return 'notAudio';
    if (bytes.length > MAX_SOUND_BYTES) return 'tooLarge';
    sounds.push({ name: entry.name, bytes });
  }
  const indexOf = (file: string | null | undefined) => {
    const index = config.sounds.findIndex((entry) => entry.file === file);
    return index === -1 ? null : index;
  };
  return {
    sounds,
    moments: Object.fromEntries(
      SOUND_MOMENTS.map((moment) => [moment, indexOf(config.moments[moment])]),
    ) as Record<SoundMoment, number | null>,
    menuMusic: indexOf(config.menuMusic),
  };
}
