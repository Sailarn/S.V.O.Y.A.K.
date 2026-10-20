import type { ContentItem } from '@svoyak/siq';
import { describe, expect, it } from 'vitest';
import { pack } from './fixture.ts';
import { pickQuestion, showQuestion } from './pick.ts';
import { armBuzzers, resolveRace } from './race.ts';
import { startGameRecord } from './record.ts';
import { nextStep, startSteps } from './steps.ts';

const item = (kind: ContentItem['kind'], waitForFinish = true): ContentItem => ({
  kind,
  value: `${kind}.file`,
  source: 'pack',
  placement: kind === 'audio' ? 'background' : 'screen',
  waitForFinish,
});

/** A question opened and shown, its content swapped for `prompt`, its first step up. */
function playing(prompt: ContentItem[]) {
  const game = startGameRecord(pack, [1, 2]);
  pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2], 0);
  if (game.open) game.open.prompt = prompt;
  while (game.open?.announcing) showQuestion(game, 0);
  startSteps(game, 0);
  return game;
}

describe('background audio', () => {
  it('starts on a playback of its own with the step that brings it', () => {
    const game = playing([item('audio', false), item('image'), item('text')]);

    expect(game.open?.background).toMatchObject({ index: 0, playback: { anchoredAt: 0 } });
  });

  it('plays on under the steps after it, its playback untouched by theirs', () => {
    const game = playing([item('audio', false), item('image'), item('text')]);

    nextStep(game, 5_000);

    expect(game.open?.step).toBe(1);
    expect(game.open?.playback.anchoredAt).toBe(5_000);
    expect(game.open?.background).toMatchObject({ index: 0, playback: { anchoredAt: 0 } });
  });

  it('gives way to a later step with a clip of its own', () => {
    const game = playing([item('audio', false), item('image'), item('video')]);

    nextStep(game, 5_000);

    expect(game.open?.background).toBeUndefined();
  });

  it('holds for an answer, as any clip does', () => {
    const game = playing([item('audio', false), item('image')]);
    armBuzzers(game, 25, 1_000);

    resolveRace(game, new Map([[1, 2_000]]), 25, 2_000);

    expect(game.open?.background?.playback.heldSince).toBe(2_000);
  });
});
