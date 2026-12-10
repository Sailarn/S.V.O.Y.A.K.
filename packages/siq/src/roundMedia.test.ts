import { describe, expect, it } from 'vitest';
import { parsePackage } from './parse.ts';
import { roundMediaEntries } from './roundMedia.ts';
import { SAMPLE_PACK_XML } from './testing/fixture.ts';

const pack = parsePackage(SAMPLE_PACK_XML);

describe('roundMediaEntries', () => {
  it("lists every file the round's questions show, once each", () => {
    const entries = roundMediaEntries(pack, 0);

    expect(entries).toContain('Images/i (1).jpg');
    expect(entries).toContain('Audio/theme.mp3');
    expect(new Set(entries).size).toBe(entries.length);
  });

  it("leaves out an answer's own media, which loads only at the reveal", () => {
    const entries = roundMediaEntries(pack, 0);

    expect(entries).not.toContain('Video/відповідь.mp4');
  });

  it("lists a module cell's song, named in its content", () => {
    const withSong = structuredClone(pack);
    const cell = withSong.rounds[0]?.themes[0]?.questions[0];
    if (!cell) throw new Error('the sample pack has no first cell');
    cell.module = {
      ref: 'guess-the-song@1.6.0',
      content: { song: 'Joji - Glimpse.mp3', start: 12, artist: 'Joji', title: 'Glimpse' },
      settings: {},
    };

    const entries = roundMediaEntries(withSong, 0);

    expect(entries).toContain('Audio/Joji - Glimpse.mp3');
    expect(entries).not.toContain('Audio/Joji');
  });

  it('leaves out the questions it is told to skip', () => {
    const everything = roundMediaEntries(pack, 0);

    const noneLeft = roundMediaEntries(pack, 0, () => true);

    expect(everything.length).toBeGreaterThan(0);
    expect(noneLeft).toEqual([]);
  });

  it('is empty for a round the pack does not have', () => {
    const entries = roundMediaEntries(pack, 9);

    expect(entries).toEqual([]);
  });
});
