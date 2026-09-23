import { describe, expect, it } from 'vitest';
import { SILENT_WAV } from '@/lib/media/silence.ts';

describe('SILENT_WAV', () => {
  it('is a playable WAV file: a RIFF header over silent samples', () => {
    const [prefix, data] = SILENT_WAV.split(',');
    const bytes = Buffer.from(data ?? '', 'base64');

    expect(prefix).toBe('data:audio/wav;base64');
    expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(bytes.subarray(8, 12).toString('ascii')).toBe('WAVE');
    expect(bytes.readUInt32LE(4)).toBe(bytes.length - 8);
    expect([...bytes.subarray(44)].every((sample) => sample === 128)).toBe(true);
  });
});
