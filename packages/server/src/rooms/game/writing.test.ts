import { describe, expect, it } from 'vitest';
import { ANSWER_SECONDS, pack, pickShown, THINK_SECONDS, toLastStep } from './fixture.ts';
import { setStake } from './handover.ts';
import { armBuzzers, resolveRace } from './race.ts';
import { startGameRecord } from './record.ts';
import { endWriting, openWriting, submitAnswer, writingClosed } from './writing.ts';

const DEADLINE = 1_000 + ANSWER_SECONDS * 1000;

// Cinema's fifth cell (price 500) is the sample pack's forAll question.
function forAllGame(seats = [1, 2]) {
  const game = startGameRecord(pack, seats);
  pickShown(game, pack, { themeIndex: 0, questionIndex: 4 }, seats);
  return game;
}

function writingGame() {
  const game = forAllGame();
  openWriting(game, ANSWER_SECONDS, 1_000);
  return game;
}

describe('openWriting', () => {
  it("starts everyone's answer clock", () => {
    const game = forAllGame();

    expect(openWriting(game, ANSWER_SECONDS, 1_000)).toBe(true);
    expect(game.open?.answerDeadline).toBe(DEADLINE);
  });

  it('opens only once', () => {
    const game = writingGame();

    expect(openWriting(game, ANSWER_SECONDS, 5_000)).toBe(false);
    expect(game.open?.answerDeadline).toBe(DEADLINE);
  });

  it('waits for every stake before an everyone-stakes question can be written', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 1, questionIndex: 1 }, [1, 2]);

    expect(openWriting(game, ANSWER_SECONDS, 1_000)).toBe(false);
    setStake(game, { seat: 1, amount: 0, seatScore: 0 });
    setStake(game, { seat: 2, amount: 0, seatScore: 0 });
    toLastStep(game);
    expect(openWriting(game, ANSWER_SECONDS, 1_000)).toBe(true);
  });

  it('refuses a question answered by one seat at a time', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);

    expect(openWriting(game, ANSWER_SECONDS, 1_000)).toBe(false);
  });
});

describe('submitAnswer', () => {
  it("keeps a seat's answer while the clock runs, and lets it be sent again", () => {
    const game = writingGame();

    expect(submitAnswer(game, { seat: 1, text: 'Борат', now: 2_000 })).toBe(true);
    expect(submitAnswer(game, { seat: 1, text: 'Борат 2', now: 3_000 })).toBe(true);
    expect(game.open?.answers).toEqual({ 1: 'Борат 2' });
  });

  it('refuses before the clock has started, and once it is over', () => {
    const game = forAllGame();

    expect(submitAnswer(game, { seat: 1, text: 'рано', now: 500 })).toBe(false);
    openWriting(game, ANSWER_SECONDS, 1_000);
    expect(submitAnswer(game, { seat: 1, text: 'пізно', now: DEADLINE + 5_000 })).toBe(false);
  });

  it('still takes a draft sent the moment the clock ran out', () => {
    const game = writingGame();

    expect(submitAnswer(game, { seat: 2, text: 'встиг', now: DEADLINE + 1_000 })).toBe(true);
  });

  it('refuses a seat not taking part', () => {
    const game = writingGame();

    expect(submitAnswer(game, { seat: 3, text: 'хтось', now: 2_000 })).toBe(false);
  });

  it('takes a typed answer from the seat holding the floor, instead of answering aloud', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS, 1_000);
    resolveRace(game, new Map([[2, 1_100]]), ANSWER_SECONDS, 1_100);

    expect(submitAnswer(game, { seat: 1, text: 'не я', now: 1_200 })).toBe(false);
    expect(submitAnswer(game, { seat: 2, text: 'Inception', now: 1_200 })).toBe(true);
    expect(game.open?.answers).toEqual({ 2: 'Inception' });
  });
});

describe('writingClosed', () => {
  it('is open while the clock runs and not everyone has sent', () => {
    const game = writingGame();
    submitAnswer(game, { seat: 1, text: 'Борат', now: 2_000 });
    const open = game.open;
    if (!open) throw new Error('no open question');

    expect(writingClosed(open, 2_000)).toBe(false);
  });

  it('closes when the clock runs out', () => {
    const open = writingGame().open;
    if (!open) throw new Error('no open question');

    expect(writingClosed(open, DEADLINE)).toBe(true);
  });

  it('closes early once everyone has sent', () => {
    const game = writingGame();
    submitAnswer(game, { seat: 1, text: 'Борат', now: 2_000 });
    submitAnswer(game, { seat: 2, text: 'Брюно', now: 2_000 });
    const open = game.open;
    if (!open) throw new Error('no open question');

    expect(writingClosed(open, 2_000)).toBe(true);
  });

  it('is never closed before writing has opened', () => {
    const open = forAllGame().open;
    if (!open) throw new Error('no open question');

    expect(writingClosed(open, 99_000)).toBe(false);
  });
});

describe('endWriting', () => {
  it('ends the writing now, so the host can judge without waiting for the clock', () => {
    const game = writingGame();

    const ended = endWriting(game, 2_000);

    expect(ended).toBe(true);
    expect(game.open?.answerDeadline).toBe(2_000);
    expect(game.open && writingClosed(game.open, 2_000)).toBe(true);
  });

  it('refuses before writing has opened, and once the clock is over', () => {
    const notOpen = forAllGame();
    const over = writingGame();

    expect(endWriting(notOpen, 2_000)).toBe(false);
    expect(endWriting(over, DEADLINE)).toBe(false);
  });
});
