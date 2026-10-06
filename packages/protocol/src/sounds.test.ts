import { describe, expect, it } from 'vitest';
import { audioKindOf, DEFAULT_SOUND_MAP, SOUND_MOMENTS, SoundMap } from './sounds.ts';

const bytes = (...parts: (string | number[])[]) =>
  Uint8Array.from(
    parts.flatMap((part) =>
      typeof part === 'string' ? [...part].map((char) => char.charCodeAt(0)) : part,
    ),
  );

describe('SoundMap', () => {
  it('starts with every moment silent: no sounds ship with the game', () => {
    expect(SoundMap.safeParse(DEFAULT_SOUND_MAP).success).toBe(true);
    expect(SOUND_MOMENTS.every((moment) => DEFAULT_SOUND_MAP[moment] === null)).toBe(true);
  });

  it('takes a sound by the hash the room plays it under, and nothing like it', () => {
    const hash = 'a'.repeat(64);

    expect(SoundMap.safeParse({ ...DEFAULT_SOUND_MAP, wrong: hash }).success).toBe(true);
    expect(SoundMap.safeParse({ ...DEFAULT_SOUND_MAP, wrong: '../x' }).success).toBe(false);
    expect(SoundMap.safeParse({ ...DEFAULT_SOUND_MAP, wrong: 'answer_wrong' }).success).toBe(false);
  });

  it('refuses a moment left out', () => {
    const { wrong: _wrong, ...partial } = DEFAULT_SOUND_MAP;

    expect(SoundMap.safeParse(partial).success).toBe(false);
  });
});

describe('audioKindOf', () => {
  it('knows an MP3 by its tag or by its first frame', () => {
    expect(audioKindOf(bytes('ID3', [4, 0, 0]))).toBe('mp3');
    expect(audioKindOf(bytes([0xff, 0xfb, 0x90, 0x00]))).toBe('mp3');
  });

  it('knows a WAV and an M4A', () => {
    expect(audioKindOf(bytes('RIFF', [0, 0, 0, 0], 'WAVE'))).toBe('wav');
    expect(audioKindOf(bytes([0, 0, 0, 32], 'ftypM4A '))).toBe('m4a');
  });

  it('refuses anything else, whatever it is called', () => {
    expect(audioKindOf(bytes('<html><script>'))).toBeNull();
    expect(audioKindOf(bytes('RIFF', [0, 0, 0, 0], 'AVI '))).toBeNull();
    expect(audioKindOf(new Uint8Array())).toBeNull();
  });
});
