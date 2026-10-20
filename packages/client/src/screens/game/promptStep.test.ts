import type { ContentItem } from '@svoyak/siq';
import { describe, expect, it } from 'vitest';
import {
  lineAt,
  lineBeside,
  lookBackSlides,
  stepOnScreen,
  waitsForClip,
} from '@/screens/game/promptStep.ts';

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

  it('leaves background music out of the step: it plays on a player of its own', () => {
    const music = { ...clip, waitForFinish: false };

    expect(stepOnScreen([music, picture], 0)).toEqual([{ item: picture, index: 1 }]);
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

describe('the host’s line', () => {
  const line: ContentItem = { ...item('text', 'Що трапиться?'), placement: 'replic' };
  const film = item('video', 'car.mp4');

  it('stands beside a question that has something to look at after it', () => {
    expect(lineBeside([line, film])).toBe(true);
    expect(lineBeside([line, clip])).toBe(false);
    expect(lineBeside([listen, film])).toBe(false);
  });

  it('stays up from its own step on', () => {
    expect(lineAt([line, film], 0)).toEqual({ item: line, index: 0 });
    expect(lineAt([line, film], 1)).toEqual({ item: line, index: 0 });
    expect(lineAt([film, line], 0)).toBeNull();
  });
});

describe('lookBackSlides', () => {
  it('is one slide a step of the content', () => {
    const prompt = [item('text', 'ВНІМАНІЄ'), item('video', 'bike.mp4'), item('text', 'Колір?')];

    expect(lookBackSlides({ prompt })).toBe(3);
  });

  it('adds a slide for the lettered choices', () => {
    const options = [{ label: 'A', content: [item('text', 'Чад')] }];

    expect(lookBackSlides({ prompt: [item('image', 'flag.jpg')], options })).toBe(2);
  });
});
