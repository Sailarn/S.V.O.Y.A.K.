import { describe, expect, it } from 'vitest';
import {
  ANSWER_SECONDS,
  handedSecret,
  pack,
  pickShown,
  stakeGame,
  THINK_SECONDS,
  toLastStep,
} from './fixture.ts';
import { chooseAnswerer, chooseSecretPrice, passBid, placeBid, setStake } from './handover.ts';
import { armBuzzers, resolveRace } from './race.ts';
import { startGameRecord } from './record.ts';
import { giveUpQuestion, judgeAnswer, judgeSeatAnswer, selectAnswer } from './verdict.ts';
import { openWriting, submitAnswer } from './writing.ts';

describe('judgeAnswer', () => {
  function raceWonBy(seat: number) {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS, 1_000);
    resolveRace(game, new Map([[seat, 1_100]]), ANSWER_SECONDS, 1_100);
    return game;
  }

  it('refuses when there is no winner waiting to be judged', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);

    expect(judgeAnswer(game, pack, [1, 2], 'right')).toBeNull();
  });

  it('closes the question on a right answer: the cell is spent and the answer revealed', () => {
    const game = raceWonBy(2);

    const result = judgeAnswer(game, pack, [1, 2], 'right');

    expect(result).toEqual({ winnerSeat: 2, price: 100 });
    expect(game.rounds[0]?.themes[0]?.questions[0]?.played).toBe(true);
    expect(game.open?.reveal).toEqual({
      right: pack.rounds[0]?.themes[0]?.questions[0]?.right,
      content: pack.rounds[0]?.themes[0]?.questions[0]?.answerContent,
    });
  });

  it('gives the next turn to whoever answered correctly', () => {
    const game = raceWonBy(2);

    judgeAnswer(game, pack, [1, 2], 'right');

    expect(game.pickerSeat).toBe(2);
  });

  it('shuts the seat out and reopens the buzzers on a wrong answer, with others left to try', () => {
    const game = raceWonBy(2);

    const result = judgeAnswer(game, pack, [1, 2], 'wrong');

    expect(result).toEqual({ winnerSeat: 2, price: 100 });
    expect(game.open?.lockedOut).toEqual([2]);
    // A wrong answer is not a false start — the seat's own button has to tell them apart.
    expect(game.open?.falseStartUntil).toEqual({});
    expect(game.open?.race).toBeNull();
    expect(game.rounds[0]?.themes[0]?.questions[0]?.played).toBe(false);
    expect(game.open?.reveal).toBeNull();
    // Paused since the winning buzz itself (`resolveRace`, 1_100), not reset here — the
    // table's own clock was never running while this seat was being judged.
    expect(game.open?.pausedAt).toBe(1_100);
  });

  it('leaves the think clock frozen at its buzz-time value once a right answer closes the question', () => {
    const game = raceWonBy(2);

    judgeAnswer(game, pack, [1, 2], 'right');

    // Paused since the winning buzz (`resolveRace`, 1_100) and never touched again —
    // the question is over, so it no longer matters, but nothing resets it either.
    expect(game.open?.pausedAt).toBe(1_100);
  });

  it('closes the question anyway once every seated player has tried and failed', () => {
    const game = raceWonBy(1);
    judgeAnswer(game, pack, [1, 2], 'wrong');
    armBuzzers(game, THINK_SECONDS, 1_300);
    resolveRace(game, new Map([[2, 1_350]]), ANSWER_SECONDS, 1_350);

    const result = judgeAnswer(game, pack, [1, 2], 'wrong');

    expect(result).toEqual({ winnerSeat: 2, price: 100 });
    expect(game.open?.lockedOut.sort()).toEqual([1, 2]);
    expect(game.rounds[0]?.themes[0]?.questions[0]?.played).toBe(true);
    expect(game.open?.reveal).not.toBeNull();
  });

  it('closes the question once the think clock had already run out when the winner buzzed, even with others left to try', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS, 1_000);
    const thinkDeadline = game.open?.thinkDeadline ?? 0;
    resolveRace(game, new Map([[1, thinkDeadline]]), ANSWER_SECONDS, thinkDeadline);

    const result = judgeAnswer(game, pack, [1, 2], 'wrong');

    expect(result).toEqual({ winnerSeat: 1, price: 100 });
    // Seat 2 never got a turn — the clock, not the seat list, is what closed it.
    expect(game.open?.lockedOut).toEqual([1]);
    expect(game.rounds[0]?.themes[0]?.questions[0]?.played).toBe(true);
    expect(game.open?.reveal).not.toBeNull();
  });

  it('still reopens the buzzers on a wrong answer while the think clock had time left when the winner buzzed', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS, 1_000);
    const thinkDeadline = game.open?.thinkDeadline ?? 0;
    resolveRace(game, new Map([[1, thinkDeadline - 1]]), ANSWER_SECONDS, thinkDeadline - 1);

    judgeAnswer(game, pack, [1, 2], 'wrong');

    expect(game.open?.race).toBeNull();
    expect(game.open?.reveal).toBeNull();
  });

  it('leaves the previous picker in the turn when a question nobody took closes', () => {
    const game = raceWonBy(1);
    judgeAnswer(game, pack, [1, 2], 'wrong');
    armBuzzers(game, THINK_SECONDS, 1_300);
    resolveRace(game, new Map([[2, 1_350]]), ANSWER_SECONDS, 1_350);

    judgeAnswer(game, pack, [1, 2], 'wrong');

    expect(game.pickerSeat).toBe(1);
  });

  it('closes a secret question on a wrong answer instead of reopening it for the rest of the table', () => {
    const game = startGameRecord(pack, [1, 2, 3]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 2 }, [1, 2, 3]);
    chooseAnswerer(game, 2, 1_000);
    chooseSecretPrice(game, 500);

    const result = judgeAnswer(game, pack, [1, 2, 3], 'wrong');

    expect(result).toEqual({ winnerSeat: 2, price: 500 });
    // Seats 1 and 3 never got a turn — only the chosen seat ever answers a secret question.
    expect(game.open?.lockedOut).toEqual([2]);
    expect(game.open?.reveal).not.toBeNull();
    expect(game.rounds[0]?.themes[0]?.questions[2]?.played).toBe(true);
  });

  it('refuses to judge a secret question before its price is chosen', () => {
    const game = handedSecret();

    expect(judgeAnswer(game, pack, [1, 2], 'right')).toBeNull();
    expect(game.open?.reveal).toBeNull();
  });

  it("uses a secret question's chosen price, not the board price", () => {
    const game = handedSecret();
    chooseSecretPrice(game, 100);

    expect(judgeAnswer(game, pack, [1, 2], 'right')).toEqual({ winnerSeat: 2, price: 100 });
  });

  it('closes a stake question on a wrong answer instead of reopening it, crediting the price it was won at', () => {
    const game = stakeGame([1, 2, 3]);
    placeBid(game, 1, 100, 500, 1_000);
    passBid(game, 2);
    passBid(game, 3);

    const result = judgeAnswer(game, pack, [1, 2, 3], 'wrong');

    expect(result).toEqual({ winnerSeat: 1, price: 100 });
    expect(game.open?.reveal).not.toBeNull();
  });

  it('uses the winning bid as the price, not the board price, once a stake auction resolves', () => {
    const game = stakeGame([1, 2]);
    placeBid(game, 1, 100, 500);
    placeBid(game, 2, 300, 500);
    passBid(game, 1);

    const result = judgeAnswer(game, pack, [1, 2], 'right');

    expect(result).toEqual({ winnerSeat: 2, price: 300 });
  });
});

describe('selectAnswer', () => {
  // Music's third cell (price 300) is the sample pack's lettered-options question:
  // A Cello, B Flute, C Drum, right answer A.
  function raceWonBy(seat: number) {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 1, questionIndex: 2 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS, 1_000);
    resolveRace(game, new Map([[seat, 1_100]]), ANSWER_SECONDS, 1_100);
    return game;
  }

  it('refuses a question the pack gave no options to', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS, 1_000);
    resolveRace(game, new Map([[1, 1_100]]), ANSWER_SECONDS);

    expect(selectAnswer(game, pack, [1, 2], 1, 'A')).toBeNull();
  });

  it('refuses a label the pack never offered', () => {
    const game = raceWonBy(1);

    expect(selectAnswer(game, pack, [1, 2], 1, 'Z')).toBeNull();
    expect(game.open?.wrongLabels).toEqual([]);
  });

  it('refuses a seat that is not the one currently holding the floor', () => {
    const game = raceWonBy(1);

    expect(selectAnswer(game, pack, [1, 2], 2, 'A')).toBeNull();
  });

  it('ends the question, nobody scoring, once only the right choice is left untried', () => {
    const game = startGameRecord(pack, [1, 2, 3]);
    pickShown(game, pack, { themeIndex: 1, questionIndex: 2 }, [1, 2, 3]);
    armBuzzers(game, THINK_SECONDS, 1_000);
    resolveRace(game, new Map([[1, 1_100]]), ANSWER_SECONDS, 1_100);
    selectAnswer(game, pack, [1, 2, 3], 1, 'B');
    const afterOne = game.open?.reveal;
    armBuzzers(game, THINK_SECONDS, 2_000);
    resolveRace(game, new Map([[2, 2_100]]), ANSWER_SECONDS, 2_100);

    const result = selectAnswer(game, pack, [1, 2, 3], 2, 'C');

    expect(afterOne).toBeNull();
    expect(result?.correct).toBe(false);
    expect(game.open?.reveal?.right).toEqual(['A']);
    expect(game.rounds[0]?.themes[1]?.questions[2]?.played).toBe(true);
  });

  it('closes the question and scores it on the right label', () => {
    const game = raceWonBy(2);

    const result = selectAnswer(game, pack, [1, 2], 2, 'A');

    expect(result).toEqual({ winnerSeat: 2, price: 300, correct: true });
    expect(game.open?.reveal).not.toBeNull();
    expect(game.rounds[0]?.themes[1]?.questions[2]?.played).toBe(true);
  });

  it('marks a wrong label and reopens the buzzers, with others left to try', () => {
    const game = raceWonBy(1);

    const result = selectAnswer(game, pack, [1, 2], 1, 'B');

    expect(result).toEqual({ winnerSeat: 1, price: 300, correct: false });
    expect(game.open?.wrongLabels).toEqual(['B']);
    expect(game.open?.lockedOut).toEqual([1]);
    expect(game.open?.race).toBeNull();
    expect(game.open?.reveal).toBeNull();
  });

  it('never records the same wrong label twice', () => {
    const first = raceWonBy(1);
    selectAnswer(first, pack, [1, 2], 1, 'B');
    armBuzzers(first, THINK_SECONDS, 1_300);
    resolveRace(first, new Map([[2, 1_350]]), ANSWER_SECONDS, 1_350);

    selectAnswer(first, pack, [1, 2], 2, 'B');

    expect(first.open?.wrongLabels).toEqual(['B']);
  });
});

describe('judgeSeatAnswer', () => {
  // Cinema's fifth cell (price 500) is the sample pack's forAll question.
  const AFTER = 1_000 + ANSWER_SECONDS * 1000;
  function forAllGame(seats: number[]) {
    const game = startGameRecord(pack, seats);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 4 }, seats);
    openWriting(game, ANSWER_SECONDS, 1_000);
    return game;
  }

  it('judges one seat, removing it from pending without revealing yet', () => {
    const game = forAllGame([1, 2, 3]);

    const result = judgeSeatAnswer(game, pack, { seat: 2, now: AFTER });

    expect(result).toEqual({ price: 500 });
    expect(game.open?.allAnswer?.pending).toEqual([1, 3]);
    expect(game.open?.reveal).toBeNull();
    expect(game.rounds[0]?.themes[0]?.questions[4]?.played).toBe(false);
  });

  it('reveals the answer and spends the cell once the last pending seat is judged', () => {
    const game = forAllGame([1, 2]);
    judgeSeatAnswer(game, pack, { seat: 1, now: AFTER });

    const result = judgeSeatAnswer(game, pack, { seat: 2, now: AFTER });

    expect(result).toEqual({ price: 500 });
    expect(game.open?.allAnswer?.pending).toEqual([]);
    expect(game.open?.reveal).not.toBeNull();
    expect(game.rounds[0]?.themes[0]?.questions[4]?.played).toBe(true);
  });

  it('waits until everyone has written: the clock ran out, or everyone sent', () => {
    const game = forAllGame([1, 2]);

    expect(judgeSeatAnswer(game, pack, { seat: 1, now: 2_000 })).toBeNull();
    submitAnswer(game, { seat: 1, text: 'Борат', now: 2_000 });
    submitAnswer(game, { seat: 2, text: 'Брюно', now: 2_000 });
    expect(judgeSeatAnswer(game, pack, { seat: 1, now: 2_000 })).toEqual({ price: 500 });
  });

  it('refuses before writing has even opened', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 4 }, [1, 2]);

    expect(judgeSeatAnswer(game, pack, { seat: 1, now: 99_000 })).toBeNull();
  });

  it('refuses a seat that has already been judged', () => {
    const game = forAllGame([1, 2]);
    judgeSeatAnswer(game, pack, { seat: 1, now: AFTER });

    expect(judgeSeatAnswer(game, pack, { seat: 1, now: AFTER })).toBeNull();
  });

  it('refuses a seat that was never part of this question', () => {
    const game = forAllGame([1, 2]);

    expect(judgeSeatAnswer(game, pack, { seat: 3, now: AFTER })).toBeNull();
  });

  it('refuses for a question that is not forAll', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);

    expect(judgeSeatAnswer(game, pack, { seat: 1, now: AFTER })).toBeNull();
  });

  it('refuses when there is no open question', () => {
    const game = startGameRecord(pack, [1, 2]);

    expect(judgeSeatAnswer(game, pack, { seat: 1, now: AFTER })).toBeNull();
  });

  it("uses each seat's own stake as its price, once a stakeAll question reaches judging", () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 1, questionIndex: 1 }, [1, 2]);
    setStake(game, 1, 300, 500);
    setStake(game, 2, 150, 500);
    toLastStep(game);
    openWriting(game, ANSWER_SECONDS, 1_000);

    expect(judgeSeatAnswer(game, pack, { seat: 1, now: AFTER })).toEqual({ price: 300 });
    expect(judgeSeatAnswer(game, pack, { seat: 2, now: AFTER })).toEqual({ price: 150 });
  });
});

describe('giveUpQuestion', () => {
  it('reveals the answer and spends the cell, without a winner to judge', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS);

    expect(giveUpQuestion(game, pack)).toBe(true);
    expect(game.rounds[0]?.themes[0]?.questions[0]?.played).toBe(true);
    expect(game.open?.reveal).toEqual({
      right: pack.rounds[0]?.themes[0]?.questions[0]?.right,
      content: pack.rounds[0]?.themes[0]?.questions[0]?.answerContent,
    });
  });

  it('works with a winner still waiting to be judged, crediting nobody', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS);
    resolveRace(game, new Map([[1, 1_050]]), ANSWER_SECONDS);
    const pickerBefore = game.pickerSeat;

    expect(giveUpQuestion(game, pack)).toBe(true);
    expect(game.pickerSeat).toBe(pickerBefore);
  });

  it('refuses when there is no open question', () => {
    const game = startGameRecord(pack, [1, 2]);

    expect(giveUpQuestion(game, pack)).toBe(false);
  });

  it('refuses once the question is already decided', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    giveUpQuestion(game, pack);

    expect(giveUpQuestion(game, pack)).toBe(false);
  });
});

describe('once the question is decided', () => {
  function openCell(cell: { themeIndex: number; questionIndex: number }, seats = [1, 2]) {
    const game = startGameRecord(pack, seats);
    pickShown(game, pack, cell, seats);
    return game;
  }

  it('refuses a second verdict on the same answer', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS, 1_000);
    resolveRace(game, new Map([[1, 1_100]]), ANSWER_SECONDS, 1_100);
    judgeAnswer(game, pack, [1, 2], 'right');

    expect(judgeAnswer(game, pack, [1, 2], 'right')).toBeNull();
  });

  it('refuses to judge a seat of an everyone-answers question', () => {
    const game = openCell({ themeIndex: 0, questionIndex: 4 });
    giveUpQuestion(game, pack);

    expect(judgeSeatAnswer(game, pack, { seat: 1, now: 99_000 })).toBeNull();
  });
});
