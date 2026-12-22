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
import {
  everyoneMarked,
  finishAllAnswer,
  giveUpQuestion,
  judgeAnswer,
  markSeat,
  selectAnswer,
} from './verdict.ts';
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

    expect(judgeAnswer(game, pack, [1, 2], { outcome: 'right' })).toBeNull();
  });

  it('closes the question on a right answer: the cell is spent and the answer revealed', () => {
    const game = raceWonBy(2);

    const result = judgeAnswer(game, pack, [1, 2], { outcome: 'right' });

    expect(result).toEqual({ winnerSeat: 2, price: 100 });
    expect(game.rounds[0]?.themes[0]?.questions[0]).toMatchObject({ played: true, opened: true });
    expect(game.open?.reveal).toEqual({
      right: pack.rounds[0]?.themes[0]?.questions[0]?.right,
      content: pack.rounds[0]?.themes[0]?.questions[0]?.answerContent,
    });
  });

  it('gives the next turn to whoever answered correctly', () => {
    const game = raceWonBy(2);

    judgeAnswer(game, pack, [1, 2], { outcome: 'right' });

    expect(game.pickerSeat).toBe(2);
  });

  it('shuts the seat out and reopens the buzzers on a wrong answer, with others left to try', () => {
    const game = raceWonBy(2);

    const result = judgeAnswer(game, pack, [1, 2], { outcome: 'wrong' });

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

    judgeAnswer(game, pack, [1, 2], { outcome: 'right' });

    // Paused since the winning buzz (`resolveRace`, 1_100) and never touched again —
    // the question is over, so it no longer matters, but nothing resets it either.
    expect(game.open?.pausedAt).toBe(1_100);
  });

  it('closes the question anyway once every seated player has tried and failed', () => {
    const game = raceWonBy(1);
    judgeAnswer(game, pack, [1, 2], { outcome: 'wrong' });
    armBuzzers(game, THINK_SECONDS, 1_300);
    resolveRace(game, new Map([[2, 1_350]]), ANSWER_SECONDS, 1_350);

    const result = judgeAnswer(game, pack, [1, 2], { outcome: 'wrong' });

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

    const result = judgeAnswer(game, pack, [1, 2], { outcome: 'wrong' });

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

    judgeAnswer(game, pack, [1, 2], { outcome: 'wrong' });

    expect(game.open?.race).toBeNull();
    expect(game.open?.reveal).toBeNull();
  });

  it('leaves the previous picker in the turn when a question nobody took closes', () => {
    const game = raceWonBy(1);
    judgeAnswer(game, pack, [1, 2], { outcome: 'wrong' });
    armBuzzers(game, THINK_SECONDS, 1_300);
    resolveRace(game, new Map([[2, 1_350]]), ANSWER_SECONDS, 1_350);

    judgeAnswer(game, pack, [1, 2], { outcome: 'wrong' });

    expect(game.pickerSeat).toBe(1);
  });

  it('closes a secret question on a wrong answer instead of reopening it for the rest of the table', () => {
    const game = startGameRecord(pack, [1, 2, 3]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 2 }, [1, 2, 3]);
    chooseAnswerer(game, 2, 1_000);
    chooseSecretPrice(game, 500);

    const result = judgeAnswer(game, pack, [1, 2, 3], { outcome: 'wrong' });

    expect(result).toEqual({ winnerSeat: 2, price: 500 });
    // Seats 1 and 3 never got a turn — only the chosen seat ever answers a secret question.
    expect(game.open?.lockedOut).toEqual([2]);
    expect(game.open?.reveal).not.toBeNull();
    expect(game.rounds[0]?.themes[0]?.questions[2]?.played).toBe(true);
  });

  it('refuses to judge a secret question before its price is chosen', () => {
    const game = handedSecret();

    expect(judgeAnswer(game, pack, [1, 2], { outcome: 'right' })).toBeNull();
    expect(game.open?.reveal).toBeNull();
  });

  it("uses a secret question's chosen price, not the board price", () => {
    const game = handedSecret();
    chooseSecretPrice(game, 100);

    expect(judgeAnswer(game, pack, [1, 2], { outcome: 'right' })).toEqual({
      winnerSeat: 2,
      price: 100,
    });
  });

  it('closes a stake question on a wrong answer instead of reopening it, crediting the price it was won at', () => {
    const game = stakeGame([1, 2, 3]);
    placeBid(game, { seat: 1, amount: 100, seatScore: 500, now: 1_000 });
    passBid(game, 2);
    passBid(game, 3);

    const result = judgeAnswer(game, pack, [1, 2, 3], { outcome: 'wrong' });

    expect(result).toEqual({ winnerSeat: 1, price: 100 });
    expect(game.open?.reveal).not.toBeNull();
  });

  it('uses the winning bid as the price, not the board price, once a stake auction resolves', () => {
    const game = stakeGame([1, 2]);
    placeBid(game, { seat: 1, amount: 100, seatScore: 500 });
    placeBid(game, { seat: 2, amount: 300, seatScore: 500 });
    passBid(game, 1);

    const result = judgeAnswer(game, pack, [1, 2], { outcome: 'right' });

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

    expect(selectAnswer(game, pack, [1, 2], { seat: 1, label: 'A' })).toBeNull();
  });

  it('refuses a label the pack never offered', () => {
    const game = raceWonBy(1);

    expect(selectAnswer(game, pack, [1, 2], { seat: 1, label: 'Z' })).toBeNull();
    expect(game.open?.wrongLabels).toEqual([]);
  });

  it('refuses a seat that is not the one currently holding the floor', () => {
    const game = raceWonBy(1);

    expect(selectAnswer(game, pack, [1, 2], { seat: 2, label: 'A' })).toBeNull();
  });

  it('ends the question, nobody scoring, once only the right choice is left untried', () => {
    const game = startGameRecord(pack, [1, 2, 3]);
    pickShown(game, pack, { themeIndex: 1, questionIndex: 2 }, [1, 2, 3]);
    armBuzzers(game, THINK_SECONDS, 1_000);
    resolveRace(game, new Map([[1, 1_100]]), ANSWER_SECONDS, 1_100);
    selectAnswer(game, pack, [1, 2, 3], { seat: 1, label: 'B' });
    const afterOne = game.open?.reveal;
    armBuzzers(game, THINK_SECONDS, 2_000);
    resolveRace(game, new Map([[2, 2_100]]), ANSWER_SECONDS, 2_100);

    const result = selectAnswer(game, pack, [1, 2, 3], { seat: 2, label: 'C' });

    expect(afterOne).toBeNull();
    expect(result?.correct).toBe(false);
    expect(game.open?.reveal?.right).toEqual(['A']);
    expect(game.rounds[0]?.themes[1]?.questions[2]?.played).toBe(true);
  });

  it('closes the question and scores it on the right label', () => {
    const game = raceWonBy(2);

    const result = selectAnswer(game, pack, [1, 2], { seat: 2, label: 'A' });

    expect(result).toEqual({ winnerSeat: 2, price: 300, correct: true });
    expect(game.open?.reveal).not.toBeNull();
    expect(game.rounds[0]?.themes[1]?.questions[2]?.played).toBe(true);
  });

  it('marks a wrong label and reopens the buzzers, with others left to try', () => {
    const game = raceWonBy(1);

    const result = selectAnswer(game, pack, [1, 2], { seat: 1, label: 'B' });

    expect(result).toEqual({ winnerSeat: 1, price: 300, correct: false });
    expect(game.open?.wrongLabels).toEqual(['B']);
    expect(game.open?.lockedOut).toEqual([1]);
    expect(game.open?.race).toBeNull();
    expect(game.open?.reveal).toBeNull();
  });

  it('never records the same wrong label twice', () => {
    const first = raceWonBy(1);
    selectAnswer(first, pack, [1, 2], { seat: 1, label: 'B' });
    armBuzzers(first, THINK_SECONDS, 1_300);
    resolveRace(first, new Map([[2, 1_350]]), ANSWER_SECONDS, 1_350);

    selectAnswer(first, pack, [1, 2], { seat: 2, label: 'B' });

    expect(first.open?.wrongLabels).toEqual(['B']);
  });
});

// Cinema's fifth cell (price 500) is the sample pack's forAll question, its writing open.
function forAllGame(seats: number[]) {
  const game = startGameRecord(pack, seats);
  pickShown(game, pack, { themeIndex: 0, questionIndex: 4 }, seats);
  openWriting(game, ANSWER_SECONDS, 1_000);
  return game;
}

describe('markSeat', () => {
  it('keeps the verdict as a mark, revealing nothing and leaving the seat waiting', () => {
    const game = forAllGame([1, 2, 3]);

    const marked = markSeat(game, { seat: 2, outcome: 'right', multiplier: 2 });

    expect(marked).toBe(true);
    expect(game.open?.allAnswer?.marks).toEqual({ 2: { outcome: 'right', multiplier: 2 } });
    expect(game.open?.allAnswer?.pending).toEqual([1, 2, 3]);
    expect(game.open?.reveal).toBeNull();
  });

  it('marks a seat while the others are still writing, one that never wrote too', () => {
    const game = forAllGame([1, 2]);
    submitAnswer(game, { seat: 1, text: 'Борат', now: 2_000 });

    expect(markSeat(game, { seat: 2, outcome: 'wrong', multiplier: 1 })).toBe(true);
  });

  it('lets the host change a mark until the question is decided', () => {
    const game = forAllGame([1, 2]);
    markSeat(game, { seat: 1, outcome: 'wrong', multiplier: 1 });

    markSeat(game, { seat: 1, outcome: 'right', multiplier: 1 });

    expect(game.open?.allAnswer?.marks?.[1]).toEqual({ outcome: 'right', multiplier: 1 });
  });

  it('refuses before writing has even opened', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 4 }, [1, 2]);

    expect(markSeat(game, { seat: 1, outcome: 'right', multiplier: 1 })).toBe(false);
  });

  it('refuses a seat that was never part of this question', () => {
    const game = forAllGame([1, 2]);

    expect(markSeat(game, { seat: 3, outcome: 'right', multiplier: 1 })).toBe(false);
  });

  it('refuses for a question that is not answered by everyone', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);

    expect(markSeat(game, { seat: 1, outcome: 'right', multiplier: 1 })).toBe(false);
  });
});

describe('everyoneMarked', () => {
  it('is true only once every seat taking part has a mark', () => {
    const game = forAllGame([1, 2]);
    markSeat(game, { seat: 1, outcome: 'right', multiplier: 1 });
    const before = everyoneMarked(game);

    markSeat(game, { seat: 2, outcome: 'wrong', multiplier: 1 });

    expect(before).toBe(false);
    expect(everyoneMarked(game)).toBe(true);
  });
});

describe('finishAllAnswer', () => {
  it("hands back every seat's verdict, an unmarked seat wrong, and reveals the answer", () => {
    const game = forAllGame([1, 2]);
    markSeat(game, { seat: 1, outcome: 'right', multiplier: 2 });

    const verdicts = finishAllAnswer(game, pack);

    expect(verdicts).toEqual([
      { seat: 1, outcome: 'right', multiplier: 2, price: 500 },
      { seat: 2, outcome: 'wrong', multiplier: 1, price: 500 },
    ]);
    expect(game.open?.reveal).not.toBeNull();
    expect(game.open?.allAnswer).toEqual({ pending: [] });
    expect(game.rounds[0]?.themes[0]?.questions[4]?.played).toBe(true);
  });

  it('refuses before writing has even opened', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 4 }, [1, 2]);

    expect(finishAllAnswer(game, pack)).toBeNull();
  });

  it('refuses once the question is already decided', () => {
    const game = forAllGame([1, 2]);
    finishAllAnswer(game, pack);

    expect(finishAllAnswer(game, pack)).toBeNull();
  });

  it("uses each seat's own stake as its price on an everyone-stakes question", () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 1, questionIndex: 1 }, [1, 2]);
    setStake(game, { seat: 1, amount: 300, seatScore: 500 });
    setStake(game, { seat: 2, amount: 150, seatScore: 500 });
    toLastStep(game);
    openWriting(game, ANSWER_SECONDS, 1_000);

    const prices = finishAllAnswer(game, pack)?.map((verdict) => verdict.price);

    expect(prices).toEqual([300, 150]);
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
    judgeAnswer(game, pack, [1, 2], { outcome: 'right' });

    expect(judgeAnswer(game, pack, [1, 2], { outcome: 'right' })).toBeNull();
  });

  it('refuses to mark a seat of an everyone-answers question', () => {
    const game = openCell({ themeIndex: 0, questionIndex: 4 });
    openWriting(game, ANSWER_SECONDS, 1_000);
    giveUpQuestion(game, pack);

    expect(markSeat(game, { seat: 1, outcome: 'right', multiplier: 1 })).toBe(false);
  });
});
