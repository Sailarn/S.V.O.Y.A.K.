import type { ContentItem } from '@svoyak/siq';
import { describe, expect, it } from 'vitest';
import { pack } from './fixture.ts';
import { pickQuestion, showQuestion } from './pick.ts';
import { startGameRecord } from './record.ts';
import { nextStep, startSteps } from './steps.ts';

function item(kind: ContentItem['kind'], value: string, extra: Partial<ContentItem> = {}) {
  return {
    kind,
    value,
    source: 'inline',
    placement: 'screen',
    waitForFinish: true,
    ...extra,
  } as const;
}

/** A plain cell, shown, with the content swapped for the one a test needs. */
function shownWith(prompt: ContentItem[]) {
  const game = startGameRecord(pack, [1, 2]);
  pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2], 0);
  showQuestion(game, 0);
  if (game.open) game.open.prompt = prompt;
  return game;
}

describe('startSteps', () => {
  it('starts the first step once the content is on screen, timed by reading its text', () => {
    const game = shownWith([
      item('text', 'Forty characters of text, give or take.'),
      item('text', 'b'),
    ]);

    expect(startSteps(game, 1_000)).toBe(true);
    expect(game.open).toMatchObject({ step: 0, stepStartedAt: 1_000 });
    expect(game.open?.stepUntil).toBeCloseTo(1_000 + (39 / 20) * 1000);
  });

  it('never while the cell is still announced', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2], 0);

    expect(startSteps(game, 1_000)).toBe(false);
  });

  it('gives a picture five seconds, a short text one, and the pack its own duration', () => {
    const picture = shownWith([item('image', 'a.png'), item('text', 'b')]);
    const short = shownWith([item('text', 'ok'), item('text', 'b')]);
    const timed = shownWith([item('image', 'a.png', { seconds: 2 }), item('text', 'b')]);

    startSteps(picture, 0);
    startSteps(short, 0);
    startSteps(timed, 0);

    expect(picture.open?.stepUntil).toBe(5_000);
    expect(short.open?.stepUntil).toBe(1_000);
    expect(timed.open?.stepUntil).toBe(2_000);
  });

  it('waits for audio or video to end rather than a clock', () => {
    const game = shownWith([item('audio', 'a.mp3'), item('text', 'b')]);

    startSteps(game, 0);

    expect(game.open?.stepUntil).toBeNull();
  });

  it('leaves the last step up with no clock of its own', () => {
    const game = shownWith([item('text', 'only')]);

    startSteps(game, 0);

    expect(game.open?.stepUntil).toBeNull();
  });
});

describe('nextStep', () => {
  it('moves on to the next step, from this moment', () => {
    const game = shownWith([item('text', 'a'), item('image', 'b.png'), item('text', 'c')]);
    startSteps(game, 0);

    expect(nextStep(game, 3_000)).toBe(true);
    expect(game.open).toMatchObject({ step: 1, stepStartedAt: 3_000, stepUntil: 8_000 });
  });

  it('refuses on the last step', () => {
    const game = shownWith([item('text', 'a'), item('text', 'b')]);
    startSteps(game, 0);
    nextStep(game, 1_000);

    expect(nextStep(game, 2_000)).toBe(false);
    expect(game.open?.step).toBe(1);
  });

  it('refuses before the content is on screen', () => {
    const game = shownWith([item('text', 'a'), item('text', 'b')]);

    expect(nextStep(game, 1_000)).toBe(false);
  });
});
