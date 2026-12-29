import type { Question } from '@svoyak/siq';
import { describe, expect, it } from 'vitest';
import { ANSWER_SECONDS, pack, pickShown, THINK_SECONDS } from './fixture.ts';
import { chooseAnswerer, chooseSecretPrice, passBid, placeBid } from './handover.ts';
import { armBuzzers, passQuestion, resolveRace } from './race.ts';
import { type GameRecord, startGameRecord } from './record.ts';
import { finishAllAnswer, judgeAnswer, markSeat, selectAnswer } from './verdict.ts';
import { openWriting } from './writing.ts';

const SEATS = [1, 2, 3, 4];
/** The sample pack's lettered-options question, price 300, right answer A. */
const CELL = { themeIndex: 1, questionIndex: 2 };

/** The sample pack with a fourth choice on that question, and anything else changed. */
function packWith(change: Partial<Question> = {}) {
  const edited = structuredClone(pack);
  const question = edited.rounds[0]?.themes[1]?.questions[2];
  if (!question?.options) throw new Error('The sample pack has lost its choices.');
  question.options.push({ label: 'D', content: [] });
  Object.assign(question, change);
  return edited;
}

function opened(source = packWith(), rules: Parameters<typeof startGameRecord>[2] = {}) {
  const game = startGameRecord(source, SEATS, { fallingPrice: true, ...rules });
  pickShown(game, source, CELL, SEATS);
  return game;
}

/** `seat` wins the buzzers, opened at `at`. */
function buzz(game: GameRecord, seat: number, at: number): void {
  armBuzzers(game, THINK_SECONDS, at);
  resolveRace(game, new Map([[seat, at + 100]]), ANSWER_SECONDS, at + 100);
}

/** `seat` wins the buzzers and taps `label`: what it played for. */
function tap(game: GameRecord, { seat, label, at }: { seat: number; label: string; at: number }) {
  buzz(game, seat, at);
  return selectAnswer(game, packWith(), SEATS, { seat, label })?.price;
}

describe('a price that falls with every wrong choice', () => {
  it('costs each player what they played for, and is lower for the next', () => {
    const game = opened();

    const prices = [
      tap(game, { seat: 1, label: 'B', at: 1_000 }),
      tap(game, { seat: 2, label: 'C', at: 2_000 }),
      tap(game, { seat: 3, label: 'A', at: 3_000 }),
    ];

    expect(prices).toEqual([300, 225, 150]);
  });

  it('stays whole without the rule', () => {
    const game = opened(packWith(), { fallingPrice: false });

    tap(game, { seat: 1, label: 'B', at: 1_000 });

    expect(tap(game, { seat: 2, label: 'A', at: 2_000 })).toBe(300);
  });

  it('does not fall for the choice that ends the question', () => {
    const game = opened();
    tap(game, { seat: 1, label: 'B', at: 1_000 });
    tap(game, { seat: 2, label: 'C', at: 2_000 });

    const last = tap(game, { seat: 3, label: 'D', at: 3_000 });

    expect(last).toBe(150);
    expect(game.open?.reveal).not.toBeNull();
    expect(game.open?.priceDrops).toBe(2);
  });

  it('does not fall on a question of two choices, over with the first wrong one', () => {
    const [a, b] = packWith().rounds[0]?.themes[1]?.questions[2]?.options ?? [];
    const source = packWith({ options: a && b ? [a, b] : [] });
    const game = opened(source);
    buzz(game, 1, 1_000);

    const result = selectAnswer(game, source, SEATS, { seat: 1, label: 'B' });

    expect(result?.price).toBe(300);
    expect(game.open?.reveal).not.toBeNull();
    expect(game.open?.priceDrops).toBeUndefined();
  });

  it('does not fall for a pass, nor for a wrong answer with no choice tapped', () => {
    const game = opened();
    armBuzzers(game, THINK_SECONDS, 1_000);
    passQuestion(game, 4, SEATS);
    buzz(game, 1, 1_000);

    judgeAnswer(game, packWith(), SEATS, { outcome: 'wrong' });

    expect(tap(game, { seat: 2, label: 'A', at: 2_000 })).toBe(300);
  });

  it('falls once for a choice tapped twice', () => {
    const game = opened();
    tap(game, { seat: 1, label: 'B', at: 1_000 });
    tap(game, { seat: 2, label: 'B', at: 2_000 });

    expect(tap(game, { seat: 3, label: 'A', at: 3_000 })).toBe(225);
  });

  it('is whole again on the next question', () => {
    const source = packWith();
    const game = opened(source);
    tap(game, { seat: 1, label: 'B', at: 1_000 });
    game.open = null;

    pickShown(game, source, CELL, SEATS);

    expect(tap(game, { seat: 2, label: 'A', at: 2_000 })).toBe(300);
  });
});

describe('a question one player answers alone keeps its price', () => {
  it('a cat, at the price chosen for it', () => {
    const price = { minimum: 100, maximum: 500, step: 100 };
    const source = packWith({ kind: 'secret', secret: { price, selectionMode: '' } });
    const game = opened(source);
    chooseAnswerer(game, 2, 1_000);
    chooseSecretPrice(game, 400);

    const result = selectAnswer(game, source, SEATS, { seat: 2, label: 'B' });

    expect(result).toMatchObject({ price: 400, correct: false });
    expect(game.open?.reveal).not.toBeNull();
    expect(game.open?.priceDrops).toBeUndefined();
  });

  it('an auction, at the winning bid', () => {
    const source = packWith({ kind: 'stake' });
    const game = opened(source);
    placeBid(game, { seat: 1, amount: 700, seatScore: 1_000, now: 1_000 });
    for (const seat of [2, 3, 4]) passBid(game, seat, 1_000);

    const result = selectAnswer(game, source, SEATS, { seat: 1, label: 'B' });

    expect(result).toMatchObject({ price: 700, correct: false });
    expect(game.open?.reveal).not.toBeNull();
    expect(game.open?.priceDrops).toBeUndefined();
  });

  it.each([
    ['a no-risk one', packWith({ kind: 'noRisk' }), {}],
    ['any, in a turn-taking game', packWith(), { turnTaking: true }],
  ])('%s, at double', (_name, source, rules) => {
    const game = opened(source, rules);

    const result = selectAnswer(game, source, SEATS, { seat: 1, label: 'B' });

    expect(result).toMatchObject({ price: 600, correct: false });
    expect(game.open?.reveal).not.toBeNull();
    expect(game.open?.priceDrops).toBeUndefined();
  });
});

it('a question everyone answers is worth the same to all of them', () => {
  const source = packWith({ kind: 'forAll' });
  const game = opened(source);
  openWriting(game, ANSWER_SECONDS, 1_000);
  markSeat(game, { seat: 1, outcome: 'wrong', multiplier: 1 });
  markSeat(game, { seat: 2, outcome: 'right', multiplier: 1 });

  const verdicts = finishAllAnswer(game, source);

  expect(verdicts?.map((verdict) => verdict.price)).toEqual([300, 300, 300, 300]);
});
