import type { Pack } from '@svoyak/siq';
import { describe, expect, it } from 'vitest';
import { ANSWER_SECONDS, pack, pickShown, THINK_SECONDS } from './fixture.ts';
import { answerNumber, judgeNumbers } from './numbers.ts';
import { armBuzzers, resolveRace } from './race.ts';
import { startGameRecord } from './record.ts';
import { openWriting, submitAnswer } from './writing.ts';

/** The sample pack with one cell made a number question: 1914, two either way. */
function withNumber(cell: { themeIndex: number; questionIndex: number }, edit = {}): Pack {
  const edited = structuredClone(pack);
  const question = edited.rounds[0]?.themes[cell.themeIndex]?.questions[cell.questionIndex];
  if (question) Object.assign(question, { right: ['1914'], number: { deviation: 2 }, ...edit });
  return edited;
}

const PLAIN = { themeIndex: 0, questionIndex: 0 };
// Cinema's fifth cell is the sample pack's forAll question.
const EVERYONE = { themeIndex: 0, questionIndex: 4 };

function raceWonBy(source: Pack, seat: number, seats = [1, 2]) {
  const game = startGameRecord(source, seats);
  pickShown(game, source, PLAIN, seats);
  armBuzzers(game, THINK_SECONDS, 1_000);
  resolveRace(game, new Map([[seat, 1_100]]), ANSWER_SECONDS, 1_100);
  return game;
}

describe('a number question as it opens', () => {
  it('carries how far off still counts, no guesses yet', () => {
    const source = withNumber(PLAIN);
    const game = startGameRecord(source, [1, 2]);

    pickShown(game, source, PLAIN, [1, 2]);

    expect(game.open?.number).toEqual({ deviation: 2, guesses: [] });
  });

  it('plays as a plain one when its right answer is no number', () => {
    const source = withNumber(PLAIN, { right: ['the year the war began'] });
    const game = startGameRecord(source, [1, 2]);

    pickShown(game, source, PLAIN, [1, 2]);

    expect(game.open?.number).toBeUndefined();
  });
});

describe('answerNumber', () => {
  it('scores a guess within the deviation and keeps how far off it was', () => {
    const source = withNumber(PLAIN);
    const game = raceWonBy(source, 2);

    const result = answerNumber(game, source, [1, 2], { seat: 2, value: 1913, now: 2_000 });

    expect(result).toMatchObject({ winnerSeat: 2, correct: true });
    expect(game.open?.reveal).not.toBeNull();
    expect(game.open?.number?.guesses).toEqual([{ seat: 2, value: 1913, off: -1, right: true }]);
  });

  it('keeps a wrong guess up and reopens the question for the rest', () => {
    const source = withNumber(PLAIN);
    const game = raceWonBy(source, 1, [1, 2, 3]);

    const result = answerNumber(game, source, [1, 2, 3], { seat: 1, value: 1920, now: 2_000 });

    expect(result?.correct).toBe(false);
    expect(game.open?.reveal).toBeNull();
    expect(game.open?.number?.guesses).toEqual([{ seat: 1, value: 1920, off: 6, right: false }]);
  });

  it('refuses a seat not holding the floor', () => {
    const source = withNumber(PLAIN);
    const game = raceWonBy(source, 1);

    const result = answerNumber(game, source, [1, 2], { seat: 2, value: 1914, now: 2_000 });

    expect(result).toBeNull();
  });
});

describe('judgeNumbers', () => {
  const AFTER = 1_000 + ANSWER_SECONDS * 1000;

  function writtenBy(numbers: Record<number, string>) {
    const source = withNumber(EVERYONE);
    const game = startGameRecord(source, [1, 2, 3]);
    pickShown(game, source, EVERYONE, [1, 2, 3]);
    openWriting(game, ANSWER_SECONDS, 1_000);
    for (const [seat, text] of Object.entries(numbers)) {
      submitAnswer(game, { seat: Number(seat), text, now: 2_000 });
    }
    return { source, game };
  }

  it('judges every seat by the deviation at once, no number being a wrong one', () => {
    const { source, game } = writtenBy({ 1: '1915', 2: '1900' });

    const verdicts = judgeNumbers(game, source, AFTER);

    expect(verdicts.map(({ seat, outcome }) => [seat, outcome])).toEqual([
      [1, 'right'],
      [2, 'wrong'],
      [3, 'wrong'],
    ]);
    expect(game.open?.number?.guesses.map((guess) => [guess.seat, guess.off])).toEqual([
      [1, 1],
      [2, -14],
    ]);
  });

  it('waits for the writing to be over', () => {
    const { source, game } = writtenBy({ 1: '1914' });

    const verdicts = judgeNumbers(game, source, 2_500);

    expect(verdicts).toEqual([]);
  });
});
