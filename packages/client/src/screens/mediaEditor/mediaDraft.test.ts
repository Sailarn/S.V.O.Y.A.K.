import { describe, expect, it } from 'vitest';
import { EMPTY_DRAFT, editsOf, extensionOf, rangeFrom } from '@/screens/mediaEditor/mediaDraft';

const VIDEO = { name: 'Video/clip.mp4', file: new Blob(), video: true, extension: 'mp4' };
const SONG = { name: 'Audio/song.mp3', file: new Blob(), video: false, extension: 'mp3' };
const CROP = { x: 0, y: 0, width: 100, height: 50 };

describe('editsOf', () => {
  it('makes the whole file one part when none is marked', () => {
    const [edit] = editsOf(SONG, EMPTY_DRAFT, 30_000);

    expect(edit).toEqual({
      part: { fromMs: 0, toMs: 30_000 },
      video: false,
      extension: 'mp3',
      muteAll: false,
      mute: [],
      soundOnly: false,
      crop: null,
    });
  });

  it('gives every part the same sound and crop', () => {
    const draft = {
      ...EMPTY_DRAFT,
      parts: [
        { fromMs: 0, toMs: 1000 },
        { fromMs: 5000, toMs: 9000 },
      ],
      sound: 'stretches' as const,
      mutes: [{ fromMs: 6000, toMs: 7000 }],
      crop: CROP,
    };

    const edits = editsOf(VIDEO, draft, 30_000);

    expect(edits.map((edit) => [edit.part.fromMs, edit.mute.length, edit.crop])).toEqual([
      [0, 1, CROP],
      [5000, 1, CROP],
    ]);
  });

  it('crops nothing when only the sound is taken out, nor a song', () => {
    const draft = { ...EMPTY_DRAFT, soundOnly: true, crop: CROP };

    const [video] = editsOf(VIDEO, draft, 1000);
    const [song] = editsOf(SONG, draft, 1000);

    expect([video?.soundOnly, video?.crop, song?.soundOnly, song?.crop]).toEqual([
      true,
      null,
      false,
      null,
    ]);
  });
});

describe('rangeFrom', () => {
  it('runs ten seconds, or to the end', () => {
    expect([rangeFrom(2000, 60_000), rangeFrom(55_000, 60_000)]).toEqual([
      { fromMs: 2000, toMs: 12_000 },
      { fromMs: 55_000, toMs: 60_000 },
    ]);
  });
});

describe('extensionOf', () => {
  it('reads the extension, lower case', () => {
    expect([extensionOf('Video/A.MOV'), extensionOf('Audio/noext'), extensionOf('a.b/c')]).toEqual([
      'mov',
      '',
      '',
    ]);
  });
});
