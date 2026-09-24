import type { ContentItem } from '@svoyak/siq';
import { describe, expect, it } from 'vitest';
import { stepOnScreen, waitsForClip } from '@/screens/game/promptStep.ts';

const item = (kind: ContentItem['kind'], value: string): ContentItem => ({
  kind,
  value,
  source: 'inline',
  placement: 'screen',
  waitForFinish: true,
});

const listen = item('text', 'Listen');
const clip = item('audio', 'clip.mp3');
const picture = item('image', 'a.png');

describe('stepOnScreen', () => {
  it('shows only the step that is up, in place of the one before', () => {
    expect(stepOnScreen([listen, picture], 1)).toEqual([{ item: picture, index: 1 }]);
  });

  it('keeps the last thing to look at on screen under a step of audio alone', () => {
    expect(stepOnScreen([picture, clip], 1)).toEqual([
      { item: picture, index: 0 },
      { item: clip, index: 1 },
    ]);
  });

  it('plays audio alone when nothing came before it', () => {
    expect(stepOnScreen([clip, listen], 0)).toEqual([{ item: clip, index: 0 }]);
  });

  it('shows everything of a single-step question at once', () => {
    const together = [{ ...listen, waitForFinish: false }, picture];

    expect(stepOnScreen(together, 0)).toEqual([
      { item: together[0], index: 0 },
      { item: picture, index: 1 },
    ]);
  });

  it('never brings a clip back under a later step', () => {
    const film = item('video', 'film.mp4');

    expect(stepOnScreen([picture, film, clip], 2)).toEqual([
      { item: picture, index: 0 },
      { item: clip, index: 2 },
    ]);
  });
});

describe('waitsForClip', () => {
  it('is true for a step that waits for its own clip, and false for a still', () => {
    expect(waitsForClip([listen, clip], 1)).toBe(true);
    expect(waitsForClip([listen, picture], 1)).toBe(false);
  });
});
