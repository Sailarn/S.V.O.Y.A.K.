import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { convert, hasFfmpeg, probe } from './ffmpeg.ts';

const available = await hasFfmpeg();

/** A short sample made by ffmpeg itself, so the tests carry no media of their own. */
function sample(name: string, ...input: string[]): Buffer {
  const path = join(mkdtempSync(join(tmpdir(), 'svoyak-sample-')), name);
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...input, path]);
  return readFileSync(path);
}

async function streamsOf(bytes: Buffer) {
  const path = join(mkdtempSync(join(tmpdir(), 'svoyak-probe-')), 'file');
  writeFileSync(path, bytes);
  return probe(path);
}

describe.skipIf(!available)('converting with ffmpeg (needs ffmpeg)', () => {
  it('turns any video into H.264 and AAC in an MP4', async () => {
    const avi = sample(
      'clip.avi',
      '-f',
      'lavfi',
      '-i',
      'testsrc=duration=1:size=64x48:rate=5',
      '-f',
      'lavfi',
      '-i',
      'sine=duration=1',
      '-c:v',
      'mpeg4',
      '-shortest',
    );

    const converted = await convert(avi, 'mp4', false);

    expect(converted && (await streamsOf(converted))).toEqual({ video: 'h264', audio: 'aac' });
  });

  it('leaves an MP4 that is already H.264 alone, when asked only if needed', async () => {
    const mp4 = sample(
      'clip.mp4',
      '-f',
      'lavfi',
      '-i',
      'testsrc=duration=1:size=64x48:rate=5',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
    );

    expect(await convert(mp4, 'mp4', true)).toBeNull();
  });

  it('turns sound into MP3', async () => {
    const wav = sample('tone.wav', '-f', 'lavfi', '-i', 'sine=duration=1');

    const converted = await convert(wav, 'mp3', false);

    expect(converted && (await streamsOf(converted))).toEqual({ video: null, audio: 'mp3' });
  });

  it('turns an odd picture into PNG', async () => {
    const bmp = sample('red.bmp', '-f', 'lavfi', '-i', 'color=c=red:s=8x8', '-frames:v', '1');

    const converted = await convert(bmp, 'png', false);

    expect(converted?.subarray(0, 8)).toEqual(Buffer.from('89504e470d0a1a0a', 'hex'));
  });

  it('refuses what isn’t media', async () => {
    await expect(convert(Buffer.from('not a video'), 'mp4', false)).rejects.toThrow();
  });
});
