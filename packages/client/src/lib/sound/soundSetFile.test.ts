import { SOUND_SET_CONFIG } from '@svoyak/protocol';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { packSoundSet, type UnpackedSet, unpackSoundSet } from '@/lib/sound/soundSetFile';
import { EMPTY_CONFIG } from '@/state/soundSetConfig';

const mp3 = (fill: number) => Uint8Array.of(0x49, 0x44, 0x33, 4, 0, fill);
const silent = Object.fromEntries(
  Object.keys(EMPTY_CONFIG.moments).map((moment) => [moment, null]),
);

const set: UnpackedSet = {
  sounds: [
    { name: 'Фанфари', bytes: mp3(1) },
    { name: 'Фанфари', bytes: mp3(2) },
    { name: 'a/b:c', bytes: mp3(3) },
  ],
  moments: { ...silent, right: 0, wrong: 2 } as UnpackedSet['moments'],
  menuMusic: 1,
};

describe('packSoundSet', () => {
  it('names each file as people read it, safely and never twice', () => {
    const files = Object.keys(unzipSync(packSoundSet(set)));

    expect(files.sort()).toEqual(
      [SOUND_SET_CONFIG, 'sounds/a_b_c.mp3', 'sounds/Фанфари-2.mp3', 'sounds/Фанфари.mp3'].sort(),
    );
  });

  it('comes back as it went, through unpackSoundSet', () => {
    const back = unpackSoundSet(packSoundSet(set));

    expect(back).toEqual(set);
  });
});

describe('unpackSoundSet', () => {
  const zipped = (config: unknown, files: Record<string, Uint8Array> = {}) =>
    zipSync({ [SOUND_SET_CONFIG]: strToU8(JSON.stringify(config)), ...files });
  const config = {
    format: 1,
    sounds: [{ file: 'sounds/a.mp3', name: 'a' }],
    moments: { right: 'sounds/a.mp3', notAMoment: 'sounds/a.mp3' },
    menuMusic: null,
  };

  it('ignores a moment it does not know', () => {
    const back = unpackSoundSet(zipped(config, { 'sounds/a.mp3': mp3(1) }));

    expect(back).toMatchObject({ moments: { right: 0, wrong: null }, menuMusic: null });
  });

  it('refuses a file that is not a set, a config of the wrong shape, or a sound that is not audio', () => {
    expect(unpackSoundSet(strToU8('not a zip'))).toBe('notASet');
    expect(unpackSoundSet(zipped({ format: 2 }))).toBe('notASet');
    expect(unpackSoundSet(zipped(config, { 'sounds/a.mp3': strToU8('<html>') }))).toBe('notAudio');
    expect(unpackSoundSet(zipped(config))).toBe('notAudio');
  });

  it('writes a config people could read, if they looked', () => {
    const text = strFromU8(unzipSync(packSoundSet(set))[SOUND_SET_CONFIG] ?? new Uint8Array());

    expect(JSON.parse(text)).toMatchObject({ format: 1, menuMusic: 'sounds/Фанфари-2.mp3' });
  });
});
