import { describe, expect, it } from 'vitest';
import { audioKindOf } from './store.ts';

const bytes = (...parts: (string | number[])[]) =>
  Buffer.concat(
    parts.map((part) =>
      typeof part === 'string' ? Buffer.from(part, 'latin1') : Buffer.from(part),
    ),
  );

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
    expect(audioKindOf(Buffer.alloc(0))).toBeNull();
  });
});
