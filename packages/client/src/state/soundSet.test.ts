import { MAX_OWN_SOUNDS, MAX_SOUND_BYTES, MAX_SOUND_SET_BYTES } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import {
  EMPTY_CONFIG,
  nameOf,
  readConfig,
  refusalOf,
  sameBytes,
  withoutSound,
} from '@/state/soundSetConfig';

const sized = (size: number) => ({ file: { size } });

describe('refusalOf', () => {
  it('takes a file within the limits', () => {
    expect(refusalOf({ size: MAX_SOUND_BYTES }, [sized(1)])).toBeNull();
  });

  it('refuses a file past the size limit, one sound too many, or a set past its total', () => {
    expect(refusalOf({ size: MAX_SOUND_BYTES + 1 }, [])).toBe('tooLarge');
    expect(
      refusalOf(
        { size: 1 },
        Array.from({ length: MAX_OWN_SOUNDS }, () => sized(1)),
      ),
    ).toBe('tooMany');
    expect(refusalOf({ size: 2 }, [sized(MAX_SOUND_SET_BYTES - 1)])).toBe('setFull');
  });
});

describe('readConfig', () => {
  it('starts empty: no sounds ship with the game', () => {
    expect(readConfig({ getItem: () => null })).toEqual(EMPTY_CONFIG);
  });

  it('keeps what was saved, leaving out what it does not recognise', () => {
    const saved = JSON.stringify({
      moments: { right: 'a1', wrong: 7, gone: 'b2' },
      menuMusic: 'm3',
    });

    const config = readConfig({ getItem: () => saved });

    expect(config.moments.right).toBe('a1');
    expect(config.moments.wrong).toBeNull();
    expect('gone' in config.moments).toBe(false);
    expect(config.menuMusic).toBe('m3');
  });

  it('falls back to empty on anything unreadable', () => {
    expect(readConfig({ getItem: () => '{broken' })).toEqual(EMPTY_CONFIG);
  });
});

describe('withoutSound', () => {
  it('takes a removed sound out of every moment and the menu music', () => {
    const config = {
      ...EMPTY_CONFIG,
      moments: { ...EMPTY_CONFIG.moments, right: 'a1', wrong: 'b2' },
      menuMusic: 'a1',
    };

    const left = withoutSound(config, 'a1');

    expect(left.moments.right).toBeNull();
    expect(left.moments.wrong).toBe('b2');
    expect(left.menuMusic).toBeNull();
  });
});

describe('sameBytes', () => {
  it('tells the same file added twice from a different one', () => {
    expect(sameBytes(Uint8Array.of(1, 2, 3), Uint8Array.of(1, 2, 3))).toBe(true);
    expect(sameBytes(Uint8Array.of(1, 2, 3), Uint8Array.of(1, 2, 4))).toBe(false);
    expect(sameBytes(Uint8Array.of(1, 2), Uint8Array.of(1, 2, 3))).toBe(false);
  });
});

describe('nameOf', () => {
  it('names a sound after its file, without the extension', () => {
    expect(nameOf('Фанфари.v2.mp3')).toBe('Фанфари.v2');
    expect(nameOf('.wav')).toBe('.wav');
  });
});
