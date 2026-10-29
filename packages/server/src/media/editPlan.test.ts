import { MediaEdit } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { editPlan, muteFilter, NothingToEdit } from './editPlan.ts';

const MP4 = { video: 'h264', audio: 'aac' };

function edit(fields: Partial<MediaEdit>): MediaEdit {
  return MediaEdit.parse({
    part: { fromMs: 2000, toMs: 5000 },
    video: true,
    extension: 'mp4',
    ...fields,
  });
}

describe('muteFilter', () => {
  it('silences the stretches inside the part, on the part’s own clock', () => {
    const part = { fromMs: 2000, toMs: 5000 };

    const filter = muteFilter(
      [
        { fromMs: 1000, toMs: 2500 },
        { fromMs: 4000, toMs: 9000 },
        { fromMs: 6000, toMs: 7000 },
      ],
      part,
    );

    expect(filter).toBe("volume=enable='between(t,0.000,0.500)+between(t,2.000,3.000)':volume=0");
  });

  it('is nothing when no stretch falls inside', () => {
    expect(muteFilter([{ fromMs: 0, toMs: 1000 }], { fromMs: 2000, toMs: 3000 })).toBeNull();
  });
});

describe('editPlan', () => {
  it('copies a part as it is, in the original’s own format', () => {
    const plan = editPlan(edit({ extension: 'mov' }), MP4);

    expect(plan).toEqual({
      input: ['-ss', '2.000', '-t', '3.000'],
      output: ['-map', '0:v:0', '-map', '0:a:0', '-c', 'copy'],
      extension: 'mov',
    });
  });

  it('leaves the sound out of a video muted whole, the picture still copied', () => {
    expect(editPlan(edit({ muteAll: true }), MP4).output).toEqual(['-map', '0:v:0', '-c', 'copy']);
  });

  it('re-encodes only the sound to mute a stretch of a video', () => {
    const plan = editPlan(edit({ mute: [{ fromMs: 3000, toMs: 4000 }] }), MP4);

    expect(plan.output).toEqual([
      '-map',
      '0:v:0',
      '-map',
      '0:a:0',
      '-c:v',
      'copy',
      '-af',
      "volume=enable='between(t,1.000,2.000)':volume=0",
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-movflags',
      '+faststart',
    ]);
  });

  it('crops a video to even sides, its sound copied', () => {
    const plan = editPlan(edit({ crop: { x: 10, y: 20, width: 641, height: 361 } }), MP4);

    expect(plan.output.slice(4, 6)).toEqual(['-vf', 'crop=640:360:10:20']);
    expect(plan.output).toContain('libx264');
    expect(plan.output.join(' ')).toContain('-c:a copy');
    expect(plan.extension).toBe('mp4');
  });

  it('takes a video’s sound out as it is, in the container its kind goes in', () => {
    const plan = editPlan(edit({ soundOnly: true }), MP4);

    expect(plan).toMatchObject({
      output: ['-vn', '-map', '0:a:0', '-c:a', 'copy'],
      extension: 'm4a',
    });
  });

  it('keeps a song an MP3 when a stretch of it is muted', () => {
    const plan = editPlan(edit({ video: false, mute: [{ fromMs: 0, toMs: 9000 }] }), {
      video: null,
      audio: 'mp3',
    });

    expect(plan.extension).toBe('mp3');
    expect(plan.output).toContain('libmp3lame');
  });

  it('refuses a sound from a video that has none', () => {
    expect(() => editPlan(edit({ soundOnly: true }), { video: 'h264', audio: null })).toThrow(
      NothingToEdit,
    );
  });
});
