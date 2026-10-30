import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** A WAV of silence, `seconds` long, on disk under `name`: a song for the pack author to add. */
export function songOnDisk(seconds = 1, name = 'song.wav'): string {
  const rate = 8000;
  const samples = rate * seconds;
  const header = new DataView(new ArrayBuffer(44));
  const text = (at: number, value: string) => {
    for (const [index, character] of [...value].entries()) {
      header.setUint8(at + index, character.charCodeAt(0));
    }
  };
  text(0, 'RIFF');
  header.setUint32(4, 36 + samples, true);
  text(8, 'WAVEfmt ');
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, rate, true);
  header.setUint32(28, rate, true);
  header.setUint16(32, 1, true);
  header.setUint16(34, 8, true);
  text(36, 'data');
  header.setUint32(40, samples, true);
  const bytes = new Uint8Array([
    ...new Uint8Array(header.buffer),
    ...new Uint8Array(samples).fill(128),
  ]);
  const path = join(mkdtempSync(join(tmpdir(), 'svoyak-song-')), name);
  writeFileSync(path, bytes);
  return path;
}
