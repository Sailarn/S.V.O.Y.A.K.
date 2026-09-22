import { parsePackage } from '@svoyak/siq';
import { SAMPLE_PACK_XML } from '@svoyak/siq/testing';
import { describe, expect, it } from 'vitest';
import {
  armBuzzers,
  boardFrom,
  chooseAnswerer,
  clampBuzz,
  closeQuestion,
  gameEnded,
  gameViewOf,
  giveUpQuestion,
  judgeAnswer,
  judgeSeatAnswer,
  lockOutFalseStart,
  passBid,
  pickQuestion,
  placeBid,
  resolveRace,
  selectAnswer,
  setStake,
  startGameRecord,
} from './game.ts';

const pack = parsePackage(SAMPLE_PACK_XML);
const ANSWER_SECONDS = 25;
const THINK_SECONDS = 25;

describe('boardFrom', () => {
  it('carries every round, theme and price, with nothing played yet', () => {
    const board = boardFrom(pack);

    expect(board.map((round) => round.name)).toEqual(['1', 'FINAL']);
    expect(board[0]?.kind).toBe('normal');
    expect(board[1]?.kind).toBe('final');
    expect(board[0]?.themes.map((theme) => theme.name)).toEqual(['Cinema', 'Music']);
    expect(board[0]?.themes[0]?.questions.map((question) => question.price)).toEqual([
      100, 200, 300, 400, 500,
    ]);
    expect(board.flatMap((round) => round.themes).flatMap((theme) => theme.questions)).toSatisfy(
      (questions: { played: boolean }[]) =>
        questions.every((question) => question.played === false),
    );
  });

  it('never carries the question itself, only its price', () => {
    const board = boardFrom(pack);

    for (const round of board) {
      for (const theme of round.themes) {
        for (const question of theme.questions) {
          expect(Object.keys(question).sort()).toEqual(['played', 'price']);
        }
      }
    }
  });
});

describe('startGameRecord', () => {
  it('gives the first turn to the lowest occupied seat', () => {
    const game = startGameRecord(pack, [3, 1, 2]);

    expect(game.pickerSeat).toBe(1);
    expect(game.roundIndex).toBe(0);
  });

  it('has nobody to pick when nobody is seated', () => {
    expect(startGameRecord(pack, []).pickerSeat).toBeNull();
  });
});

describe('gameViewOf', () => {
  it('is exactly what a client needs to draw the board', () => {
    const game = startGameRecord(pack, [2]);

    expect(gameViewOf(game)).toEqual({
      rounds: game.rounds,
      roundIndex: 0,
      pickerSeat: 2,
      open: null,
    });
  });
});

describe('pickQuestion', () => {
  it('opens an unplayed cell, carrying its prompt off the pack', () => {
    const game = startGameRecord(pack, [2]);

    expect(pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2], 1_000)).toBe(true);
    expect(game.open).toEqual({
      themeIndex: 0,
      questionIndex: 0,
      kind: 'simple',
      prompt: pack.rounds[0]?.themes[0]?.questions[0]?.prompt,
      shownAt: 1_000,
      race: null,
      lockedOut: [],
      falseStarts: [],
      wrongLabels: [],
      thinkDeadline: null,
      pausedAt: null,
      answerDeadline: null,
      reveal: null,
    });
  });

  it('carries the pack own kind through, whatever it is', () => {
    const game = startGameRecord(pack, [2]);

    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 3 }, [2]);

    expect(game.open?.kind).toBe('noRisk');
  });

  it('carries the pack lettered options through, when it offers them', () => {
    const game = startGameRecord(pack, [2]);

    pickQuestion(game, pack, { themeIndex: 1, questionIndex: 2 }, [2]);

    expect(game.open?.options).toEqual(pack.rounds[0]?.themes[1]?.questions[2]?.options);
    expect(game.open?.options).not.toBeUndefined();
  });

  it('leaves options out entirely for a question that has none', () => {
    const game = startGameRecord(pack, [2]);

    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);

    expect(game.open).not.toHaveProperty('options');
  });

  it('opens a stake question with an auction, picker first, no bid yet', () => {
    const game = startGameRecord(pack, [3, 1, 2]);

    pickQuestion(game, pack, { themeIndex: 1, questionIndex: 0 }, [3, 1, 2]);

    expect(game.open?.stake).toEqual({
      turn: [1, 2, 3],
      highBid: null,
      highBidder: null,
      minimum: 100,
      maximum: 1_000,
      step: 100,
    });
  });

  it('leaves stake out entirely for a question that is not an auction', () => {
    const game = startGameRecord(pack, [2]);

    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);

    expect(game.open).not.toHaveProperty('stake');
  });

  it('opens a forAll question with every seated seat pending', () => {
    const game = startGameRecord(pack, [1, 2, 3]);

    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 4 }, [1, 2, 3]);

    expect(game.open?.allAnswer).toEqual({ pending: [1, 2, 3] });
  });

  it('leaves allAnswer out entirely for a question that is not forAll', () => {
    const game = startGameRecord(pack, [2]);

    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);

    expect(game.open).not.toHaveProperty('allAnswer');
  });

  it('opens a stakeAll question with every seated seat pending, no stakes yet', () => {
    const game = startGameRecord(pack, [1, 2, 3]);

    pickQuestion(game, pack, { themeIndex: 1, questionIndex: 1 }, [1, 2, 3]);

    expect(game.open?.stakeAll).toEqual({ pending: [1, 2, 3], stakes: {} });
  });

  it('leaves stakeAll out entirely for a question that is not stakeAll', () => {
    const game = startGameRecord(pack, [2]);

    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);

    expect(game.open).not.toHaveProperty('stakeAll');
  });

  it('refuses a cell that is already played', () => {
    const game = startGameRecord(pack, [2]);
    const question = game.rounds[0]?.themes[0]?.questions[0];
    if (question) question.played = true;

    expect(pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2])).toBe(false);
    expect(game.open).toBeNull();
  });

  it('refuses a cell that does not exist', () => {
    const game = startGameRecord(pack, [2]);

    expect(pickQuestion(game, pack, { themeIndex: 99, questionIndex: 0 }, [2])).toBe(false);
    expect(game.open).toBeNull();
  });

  it('refuses a second pick while one is already open', () => {
    const game = startGameRecord(pack, [2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);

    expect(pickQuestion(game, pack, { themeIndex: 0, questionIndex: 1 }, [2])).toBe(false);
    expect(game.open).toMatchObject({ themeIndex: 0, questionIndex: 0 });
  });
});

describe('armBuzzers', () => {
  it('opens the race at the given time, and starts the think clock for this question', () => {
    const game = startGameRecord(pack, [2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);

    expect(armBuzzers(game, THINK_SECONDS, 1_000)).toBe(true);
    expect(game.open?.race).toEqual({ openedAt: 1_000, winnerSeat: null });
    expect(game.open?.thinkDeadline).toBe(1_000 + THINK_SECONDS * 1000);
  });

  it('refuses when there is no open question', () => {
    const game = startGameRecord(pack, [2]);

    expect(armBuzzers(game, THINK_SECONDS)).toBe(false);
  });

  it('refuses for a secret question — chooseAnswerer is the only way in', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 2 }, [1, 2]);

    expect(armBuzzers(game, THINK_SECONDS)).toBe(false);
    expect(game.open?.race).toBeNull();
  });

  it('refuses for a forAll question — everyone already has the floor', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 4 }, [1, 2]);

    expect(armBuzzers(game, THINK_SECONDS)).toBe(false);
    expect(game.open?.race).toBeNull();
  });

  it('refuses for a stakeAll question — staking, then everyone answering, are the way in', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 1, questionIndex: 1 }, [1, 2]);

    expect(armBuzzers(game, THINK_SECONDS)).toBe(false);
    expect(game.open?.race).toBeNull();
  });

  it('refuses to arm a second time', () => {
    const game = startGameRecord(pack, [2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);
    armBuzzers(game, THINK_SECONDS, 1_000);

    expect(armBuzzers(game, THINK_SECONDS, 2_000)).toBe(false);
    expect(game.open?.race?.openedAt).toBe(1_000);
  });

  it('pushes the think deadline forward by however long the buzzers sat paused, on re-arm', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS, 1_000);
    resolveRace(game, new Map([[1, 1_050]]), ANSWER_SECONDS, 1_050);
    judgeAnswer(game, pack, [1, 2], false);

    armBuzzers(game, THINK_SECONDS, 5_000);

    // Paused the moment seat 1 buzzed (1_050) until this re-arm (5_000) — 3_950ms nobody
    // was actually waiting to buzz, added on top of the original deadline rather than
    // lost to it. Judging itself (1_050 → 1_100) is part of that same paused span.
    expect(game.open?.thinkDeadline).toBe(1_000 + THINK_SECONDS * 1000 + 3_950);
    expect(game.open?.pausedAt).toBeNull();
  });

  it('leaves the deadline alone on the very first arm, even though it was never paused', () => {
    const game = startGameRecord(pack, [2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);

    armBuzzers(game, THINK_SECONDS, 1_000);

    expect(game.open?.thinkDeadline).toBe(1_000 + THINK_SECONDS * 1000);
    expect(game.open?.pausedAt).toBeNull();
  });
});

describe('chooseAnswerer', () => {
  it('hands the question to another seat, starting the answer clock', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 2 }, [1, 2]);

    expect(chooseAnswerer(game, 2, ANSWER_SECONDS, 1_000)).toBe(true);
    expect(game.open?.race).toEqual({ openedAt: 1_000, winnerSeat: 2 });
    expect(game.open?.answerDeadline).toBe(1_000 + ANSWER_SECONDS * 1000);
  });

  it('refuses to hand it to the picker themselves', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 2 }, [1, 2]);

    expect(chooseAnswerer(game, 1, ANSWER_SECONDS)).toBe(false);
    expect(game.open?.race).toBeNull();
  });

  it('refuses for a question that is not secret', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);

    expect(chooseAnswerer(game, 2, ANSWER_SECONDS)).toBe(false);
  });

  it('refuses once an answerer is already chosen', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 2 }, [1, 2]);
    chooseAnswerer(game, 2, ANSWER_SECONDS, 1_000);

    expect(chooseAnswerer(game, 2, ANSWER_SECONDS, 2_000)).toBe(false);
    expect(game.open?.race?.openedAt).toBe(1_000);
  });

  it('refuses when there is no open question', () => {
    const game = startGameRecord(pack, [1, 2]);

    expect(chooseAnswerer(game, 2, ANSWER_SECONDS)).toBe(false);
  });
});

// The sample pack's stake question: price 100, bid range 100–1000 by 100.
function stakeGame(seats: number[]) {
  const game = startGameRecord(pack, seats);
  pickQuestion(game, pack, { themeIndex: 1, questionIndex: 0 }, seats);
  return game;
}

describe('placeBid', () => {
  it("accepts the picker's opening bid at the pack's own minimum", () => {
    const game = stakeGame([1, 2, 3]);

    expect(placeBid(game, 1, 100, 500, ANSWER_SECONDS, 1_000)).toBe(true);
    expect(game.open?.stake).toMatchObject({ turn: [2, 3, 1], highBid: 100, highBidder: 1 });
    // The answer clock starts once the auction resolves, not on the opening bid — two
    // more seats still have a turn to take.
    expect(game.open?.answerDeadline).toBeNull();
  });

  it('refuses out of turn', () => {
    const game = stakeGame([1, 2, 3]);

    expect(placeBid(game, 2, 100, 500, ANSWER_SECONDS)).toBe(false);
    expect(game.open?.stake?.highBid).toBeNull();
  });

  it('refuses a raise that is not a multiple of the pack own step above the minimum', () => {
    const game = stakeGame([1, 2, 3]);
    placeBid(game, 1, 100, 500, ANSWER_SECONDS);

    expect(placeBid(game, 2, 150, 500, ANSWER_SECONDS)).toBe(false);
    expect(game.open?.stake?.highBid).toBe(100);
  });

  it('refuses a bid that does not exceed the current high bid', () => {
    const game = stakeGame([1, 2, 3]);
    placeBid(game, 1, 100, 500, ANSWER_SECONDS);

    expect(placeBid(game, 2, 100, 500, ANSWER_SECONDS)).toBe(false);
  });

  it('refuses a bid above the pack own maximum', () => {
    const game = stakeGame([1, 2, 3]);
    placeBid(game, 1, 100, 5_000, ANSWER_SECONDS);

    expect(placeBid(game, 2, 1_100, 5_000, ANSWER_SECONDS)).toBe(false);
  });

  it('accepts the minimum even from a seat with nothing to its name', () => {
    const game = stakeGame([1, 2, 3]);

    expect(placeBid(game, 1, 100, 0, ANSWER_SECONDS)).toBe(true);
  });

  it('refuses a raise above the minimum that the seat cannot afford', () => {
    const game = stakeGame([1, 2, 3]);

    expect(placeBid(game, 1, 200, 50, ANSWER_SECONDS)).toBe(false);
  });

  it("accepts an all-in even below the pack's own minimum", () => {
    const game = stakeGame([1, 2, 3]);

    expect(placeBid(game, 1, 50, 50, ANSWER_SECONDS)).toBe(true);
    expect(game.open?.stake?.highBid).toBe(50);
  });

  it('sends a raise to the back of the turn, giving the rest another chance', () => {
    const game = stakeGame([1, 2, 3]);
    placeBid(game, 1, 100, 500, ANSWER_SECONDS);

    placeBid(game, 2, 200, 500, ANSWER_SECONDS);

    expect(game.open?.stake?.turn).toEqual([3, 1, 2]);
  });

  it('resolves the auction once one seat is left, starting the answer clock', () => {
    const game = stakeGame([1, 2]);
    placeBid(game, 1, 100, 500, ANSWER_SECONDS, 1_000);

    passBid(game, 2, ANSWER_SECONDS, 2_000);

    expect(game.open?.stake?.turn).toEqual([1]);
    expect(game.open?.race).toEqual({ openedAt: 2_000, winnerSeat: 1 });
    expect(game.open?.answerDeadline).toBe(2_000 + ANSWER_SECONDS * 1000);
  });

  it('refuses for a question that is not an auction', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);

    expect(placeBid(game, 1, 100, 500, ANSWER_SECONDS)).toBe(false);
  });
});

describe('passBid', () => {
  it("refuses the picker's own opening turn — nobody may pass before the first bid", () => {
    const game = stakeGame([1, 2, 3]);

    expect(passBid(game, 1, ANSWER_SECONDS)).toBe(false);
    expect(game.open?.stake?.turn).toEqual([1, 2, 3]);
  });

  it('refuses out of turn', () => {
    const game = stakeGame([1, 2, 3]);
    placeBid(game, 1, 100, 500, ANSWER_SECONDS);

    expect(passBid(game, 3, ANSWER_SECONDS)).toBe(false);
  });

  it('drops a seat out of the turn entirely, never letting it bid again', () => {
    const game = stakeGame([1, 2, 3]);
    placeBid(game, 1, 100, 500, ANSWER_SECONDS);

    expect(passBid(game, 2, ANSWER_SECONDS)).toBe(true);
    expect(game.open?.stake?.turn).toEqual([3, 1]);
  });

  it('refuses when there is no open question', () => {
    const game = startGameRecord(pack, [1, 2]);

    expect(passBid(game, 1, ANSWER_SECONDS)).toBe(false);
  });
});

describe('setStake', () => {
  // Cinema's second Music cell (price 200) is the sample pack's stakeAll question.
  function stakeAllGame(seats: number[]) {
    const game = startGameRecord(pack, seats);
    pickQuestion(game, pack, { themeIndex: 1, questionIndex: 1 }, seats);
    return game;
  }

  it('accepts a stake from zero up to the seat own score', () => {
    const game = stakeAllGame([1, 2]);

    expect(setStake(game, 1, 300, 500)).toBe(true);
    expect(game.open?.stakeAll).toEqual({ pending: [2], stakes: { 1: 300 } });
  });

  it('accepts staking nothing at all', () => {
    const game = stakeAllGame([1, 2]);

    expect(setStake(game, 1, 0, 500)).toBe(true);
    expect(game.open?.stakeAll?.stakes[1]).toBe(0);
  });

  it('refuses a stake above the seat own score', () => {
    const game = stakeAllGame([1, 2]);

    expect(setStake(game, 1, 600, 500)).toBe(false);
  });

  it('refuses a negative stake', () => {
    const game = stakeAllGame([1, 2]);

    expect(setStake(game, 1, -1, 500)).toBe(false);
  });

  it('refuses a seat that has already staked', () => {
    const game = stakeAllGame([1, 2]);
    setStake(game, 1, 100, 500);

    expect(setStake(game, 1, 200, 500)).toBe(false);
  });

  it('refuses a seat that was never part of this question', () => {
    const game = stakeAllGame([1, 2]);

    expect(setStake(game, 3, 100, 500)).toBe(false);
  });

  it('refuses for a question that is not stakeAll', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);

    expect(setStake(game, 1, 100, 500)).toBe(false);
  });

  it('starts per-seat judging once every seated seat has staked', () => {
    const game = stakeAllGame([1, 2]);
    setStake(game, 1, 100, 500);

    expect(game.open?.allAnswer).toBeUndefined();

    setStake(game, 2, 200, 500);

    expect(game.open?.allAnswer?.pending.slice().sort()).toEqual([1, 2]);
  });
});

describe('lockOutFalseStart', () => {
  it('shuts a seat out of the open question, and marks it a false start specifically', () => {
    const game = startGameRecord(pack, [2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);

    expect(lockOutFalseStart(game, 2)).toBe(true);
    expect(game.open?.lockedOut).toEqual([2]);
    expect(game.open?.falseStarts).toEqual([2]);
  });

  it('does nothing once the buzzers are already armed', () => {
    const game = startGameRecord(pack, [2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);
    armBuzzers(game, THINK_SECONDS);

    expect(lockOutFalseStart(game, 2)).toBe(false);
    expect(game.open?.lockedOut).toEqual([]);
  });

  it('does not lock the same seat out twice', () => {
    const game = startGameRecord(pack, [2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);
    lockOutFalseStart(game, 2);

    expect(lockOutFalseStart(game, 2)).toBe(false);
    expect(game.open?.lockedOut).toEqual([2]);
  });
});

describe('clampBuzz', () => {
  it('leaves a plausible timestamp alone', () => {
    expect(clampBuzz(1_000, 1_100, 1_200)).toBe(1_100);
  });

  it('never lets a buzz claim to predate the buzzers opening', () => {
    expect(clampBuzz(1_000, 500, 1_200)).toBe(1_000);
  });

  it('never lets a buzz claim to arrive from the future', () => {
    expect(clampBuzz(1_000, 5_000, 1_200)).toBe(1_200);
  });
});

describe('resolveRace', () => {
  it('picks the earliest buzz', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS);

    const winner = resolveRace(
      game,
      new Map([
        [1, 1_050],
        [2, 1_020],
      ]),
      ANSWER_SECONDS,
    );

    expect(winner).toBe(2);
    expect(game.open?.race?.winnerSeat).toBe(2);
  });

  it('skips a seat locked out since the race began', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS);
    game.open?.lockedOut.push(2);

    const winner = resolveRace(
      game,
      new Map([
        [1, 1_050],
        [2, 1_020],
      ]),
      ANSWER_SECONDS,
    );

    expect(winner).toBe(1);
  });

  it('resets to unarmed when nothing was buzzed in time, rather than deciding on nobody', () => {
    const game = startGameRecord(pack, [1]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1]);
    armBuzzers(game, THINK_SECONDS);

    expect(resolveRace(game, new Map(), ANSWER_SECONDS)).toBeNull();
    expect(game.open?.race).toBeNull();
  });

  it('pauses the think clock when nothing was buzzed in time', () => {
    const game = startGameRecord(pack, [1]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1]);
    armBuzzers(game, THINK_SECONDS, 1_000);

    resolveRace(game, new Map(), ANSWER_SECONDS, 1_200);

    expect(game.open?.pausedAt).toBe(1_200);
    expect(game.open?.answerDeadline).toBeNull();
  });

  it('also pauses the think clock the instant a race resolves to a winner', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS, 1_000);

    resolveRace(game, new Map([[1, 1_050]]), ANSWER_SECONDS, 1_200);

    // Nobody is left waiting for a *new* buzz once somebody has won this one — the think
    // clock freezes right here, same as if nobody had buzzed at all.
    expect(game.open?.pausedAt).toBe(1_200);
  });

  it('gives the winner their own fresh answer deadline', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS, 1_000);

    resolveRace(game, new Map([[1, 1_050]]), ANSWER_SECONDS, 1_200);

    expect(game.open?.answerDeadline).toBe(1_200 + ANSWER_SECONDS * 1000);
  });
});

describe('judgeAnswer', () => {
  function raceWonBy(seat: number) {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS, 1_000);
    resolveRace(game, new Map([[seat, 1_100]]), ANSWER_SECONDS, 1_100);
    return game;
  }

  it('refuses when there is no winner waiting to be judged', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);

    expect(judgeAnswer(game, pack, [1, 2], true)).toBeNull();
  });

  it('closes the question on a right answer: the cell is spent and the answer revealed', () => {
    const game = raceWonBy(2);

    const result = judgeAnswer(game, pack, [1, 2], true);

    expect(result).toEqual({ winnerSeat: 2, price: 100 });
    expect(game.rounds[0]?.themes[0]?.questions[0]?.played).toBe(true);
    expect(game.open?.reveal).toEqual({
      right: pack.rounds[0]?.themes[0]?.questions[0]?.right,
      content: pack.rounds[0]?.themes[0]?.questions[0]?.answerContent,
    });
  });

  it('gives the next turn to whoever answered correctly', () => {
    const game = raceWonBy(2);

    judgeAnswer(game, pack, [1, 2], true);

    expect(game.pickerSeat).toBe(2);
  });

  it('shuts the seat out and reopens the buzzers on a wrong answer, with others left to try', () => {
    const game = raceWonBy(2);

    const result = judgeAnswer(game, pack, [1, 2], false);

    expect(result).toEqual({ winnerSeat: 2, price: 100 });
    expect(game.open?.lockedOut).toEqual([2]);
    // A wrong answer is not a false start — the seat's own button has to tell them apart.
    expect(game.open?.falseStarts).toEqual([]);
    expect(game.open?.race).toBeNull();
    expect(game.rounds[0]?.themes[0]?.questions[0]?.played).toBe(false);
    expect(game.open?.reveal).toBeNull();
    // Paused since the winning buzz itself (`resolveRace`, 1_100), not reset here — the
    // table's own clock was never running while this seat was being judged.
    expect(game.open?.pausedAt).toBe(1_100);
  });

  it('leaves the think clock frozen at its buzz-time value once a right answer closes the question', () => {
    const game = raceWonBy(2);

    judgeAnswer(game, pack, [1, 2], true);

    // Paused since the winning buzz (`resolveRace`, 1_100) and never touched again —
    // the question is over, so it no longer matters, but nothing resets it either.
    expect(game.open?.pausedAt).toBe(1_100);
  });

  it('closes the question anyway once every seated player has tried and failed', () => {
    const game = raceWonBy(1);
    judgeAnswer(game, pack, [1, 2], false);
    armBuzzers(game, THINK_SECONDS, 1_300);
    resolveRace(game, new Map([[2, 1_350]]), ANSWER_SECONDS, 1_350);

    const result = judgeAnswer(game, pack, [1, 2], false);

    expect(result).toEqual({ winnerSeat: 2, price: 100 });
    expect(game.open?.lockedOut.sort()).toEqual([1, 2]);
    expect(game.rounds[0]?.themes[0]?.questions[0]?.played).toBe(true);
    expect(game.open?.reveal).not.toBeNull();
  });

  it('closes the question once the think clock had already run out when the winner buzzed, even with others left to try', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS, 1_000);
    const thinkDeadline = game.open?.thinkDeadline ?? 0;
    resolveRace(game, new Map([[1, thinkDeadline]]), ANSWER_SECONDS, thinkDeadline);

    const result = judgeAnswer(game, pack, [1, 2], false);

    expect(result).toEqual({ winnerSeat: 1, price: 100 });
    // Seat 2 never got a turn — the clock, not the seat list, is what closed it.
    expect(game.open?.lockedOut).toEqual([1]);
    expect(game.rounds[0]?.themes[0]?.questions[0]?.played).toBe(true);
    expect(game.open?.reveal).not.toBeNull();
  });

  it('still reopens the buzzers on a wrong answer while the think clock had time left when the winner buzzed', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS, 1_000);
    const thinkDeadline = game.open?.thinkDeadline ?? 0;
    resolveRace(game, new Map([[1, thinkDeadline - 1]]), ANSWER_SECONDS, thinkDeadline - 1);

    judgeAnswer(game, pack, [1, 2], false);

    expect(game.open?.race).toBeNull();
    expect(game.open?.reveal).toBeNull();
  });

  it('leaves the previous picker in the turn when a question nobody took closes', () => {
    const game = raceWonBy(1);
    judgeAnswer(game, pack, [1, 2], false);
    armBuzzers(game, THINK_SECONDS, 1_300);
    resolveRace(game, new Map([[2, 1_350]]), ANSWER_SECONDS, 1_350);

    judgeAnswer(game, pack, [1, 2], false);

    expect(game.pickerSeat).toBe(1);
  });

  it('closes a secret question on a wrong answer instead of reopening it for the rest of the table', () => {
    const game = startGameRecord(pack, [1, 2, 3]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 2 }, [1, 2, 3]);
    chooseAnswerer(game, 2, ANSWER_SECONDS, 1_000);

    const result = judgeAnswer(game, pack, [1, 2, 3], false);

    expect(result).toEqual({ winnerSeat: 2, price: 300 });
    // Seats 1 and 3 never got a turn — only the chosen seat ever answers a secret question.
    expect(game.open?.lockedOut).toEqual([2]);
    expect(game.open?.reveal).not.toBeNull();
    expect(game.rounds[0]?.themes[0]?.questions[2]?.played).toBe(true);
  });

  it('closes a stake question on a wrong answer instead of reopening it, crediting the price it was won at', () => {
    const game = stakeGame([1, 2, 3]);
    placeBid(game, 1, 100, 500, ANSWER_SECONDS, 1_000);
    passBid(game, 2, ANSWER_SECONDS);
    passBid(game, 3, ANSWER_SECONDS);

    const result = judgeAnswer(game, pack, [1, 2, 3], false);

    expect(result).toEqual({ winnerSeat: 1, price: 100 });
    expect(game.open?.reveal).not.toBeNull();
  });

  it('uses the winning bid as the price, not the board price, once a stake auction resolves', () => {
    const game = stakeGame([1, 2]);
    placeBid(game, 1, 100, 500, ANSWER_SECONDS);
    placeBid(game, 2, 300, 500, ANSWER_SECONDS);
    passBid(game, 1, ANSWER_SECONDS);

    const result = judgeAnswer(game, pack, [1, 2], true);

    expect(result).toEqual({ winnerSeat: 2, price: 300 });
  });
});

describe('selectAnswer', () => {
  // Music's third cell (price 300) is the sample pack's lettered-options question:
  // A Cello, B Flute, C Drum, right answer A.
  function raceWonBy(seat: number) {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 1, questionIndex: 2 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS, 1_000);
    resolveRace(game, new Map([[seat, 1_100]]), ANSWER_SECONDS, 1_100);
    return game;
  }

  it('refuses a question the pack gave no options to', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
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
  function forAllGame(seats: number[]) {
    const game = startGameRecord(pack, seats);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 4 }, seats);
    return game;
  }

  it('judges one seat, removing it from pending without revealing yet', () => {
    const game = forAllGame([1, 2, 3]);

    const result = judgeSeatAnswer(game, pack, 2);

    expect(result).toEqual({ price: 500 });
    expect(game.open?.allAnswer?.pending).toEqual([1, 3]);
    expect(game.open?.reveal).toBeNull();
    expect(game.rounds[0]?.themes[0]?.questions[4]?.played).toBe(false);
  });

  it('reveals the answer and spends the cell once the last pending seat is judged', () => {
    const game = forAllGame([1, 2]);
    judgeSeatAnswer(game, pack, 1);

    const result = judgeSeatAnswer(game, pack, 2);

    expect(result).toEqual({ price: 500 });
    expect(game.open?.allAnswer?.pending).toEqual([]);
    expect(game.open?.reveal).not.toBeNull();
    expect(game.rounds[0]?.themes[0]?.questions[4]?.played).toBe(true);
  });

  it('refuses a seat that has already been judged', () => {
    const game = forAllGame([1, 2]);
    judgeSeatAnswer(game, pack, 1);

    expect(judgeSeatAnswer(game, pack, 1)).toBeNull();
  });

  it('refuses a seat that was never part of this question', () => {
    const game = forAllGame([1, 2]);

    expect(judgeSeatAnswer(game, pack, 3)).toBeNull();
  });

  it('refuses for a question that is not forAll', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);

    expect(judgeSeatAnswer(game, pack, 1)).toBeNull();
  });

  it('refuses when there is no open question', () => {
    const game = startGameRecord(pack, [1, 2]);

    expect(judgeSeatAnswer(game, pack, 1)).toBeNull();
  });

  it("uses each seat's own stake as its price, once a stakeAll question reaches judging", () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 1, questionIndex: 1 }, [1, 2]);
    setStake(game, 1, 300, 500);
    setStake(game, 2, 150, 500);

    expect(judgeSeatAnswer(game, pack, 1)).toEqual({ price: 300 });
    expect(judgeSeatAnswer(game, pack, 2)).toEqual({ price: 150 });
  });
});

describe('giveUpQuestion', () => {
  it('reveals the answer and spends the cell, without a winner to judge', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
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
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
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
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    giveUpQuestion(game, pack);

    expect(giveUpQuestion(game, pack)).toBe(false);
  });
});

describe('closeQuestion', () => {
  it('returns to the board once the question is decided', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS);
    resolveRace(game, new Map([[1, 1_000]]), ANSWER_SECONDS);
    judgeAnswer(game, pack, [1, 2], true);

    expect(closeQuestion(game)).toBe(true);
    expect(game.open).toBeNull();
  });

  it('refuses while the question is still live', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);

    expect(closeQuestion(game)).toBe(false);
    expect(game.open).not.toBeNull();
  });

  it('refuses when there is no open question at all', () => {
    const game = startGameRecord(pack, [1, 2]);

    expect(closeQuestion(game)).toBe(false);
  });

  it('stays on the same round while it still has unplayed cells', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS);
    resolveRace(game, new Map([[1, 1_000]]), ANSWER_SECONDS);
    judgeAnswer(game, pack, [1, 2], true);

    closeQuestion(game);

    expect(game.roundIndex).toBe(0);
  });

  it('advances to the next round once every question in this one is played', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS);
    resolveRace(game, new Map([[1, 1_000]]), ANSWER_SECONDS);
    judgeAnswer(game, pack, [1, 2], true);
    for (const theme of game.rounds[0]?.themes ?? []) {
      for (const question of theme.questions) question.played = true;
    }

    closeQuestion(game);

    expect(game.roundIndex).toBe(1);
  });

  it('leaves the last round in place once its own board is empty too', () => {
    const game = startGameRecord(pack, [1, 2]);
    game.roundIndex = game.rounds.length - 1;
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS);
    resolveRace(game, new Map([[1, 1_000]]), ANSWER_SECONDS);
    judgeAnswer(game, pack, [1, 2], true);

    closeQuestion(game);

    expect(game.roundIndex).toBe(game.rounds.length - 1);
  });
});

describe('gameEnded', () => {
  it('is false while the current round still has unplayed cells', () => {
    const game = startGameRecord(pack, [1, 2]);
    game.roundIndex = game.rounds.length - 1;

    expect(gameEnded(game)).toBe(false);
  });

  it('is false once a round finishes if it is not the last one', () => {
    const game = startGameRecord(pack, [1, 2]);
    for (const theme of game.rounds[0]?.themes ?? []) {
      for (const question of theme.questions) question.played = true;
    }

    expect(gameEnded(game)).toBe(false);
  });

  it('is true once the last round has nothing left to play', () => {
    const game = startGameRecord(pack, [1, 2]);
    game.roundIndex = game.rounds.length - 1;
    for (const theme of game.rounds[game.roundIndex]?.themes ?? []) {
      for (const question of theme.questions) question.played = true;
    }

    expect(gameEnded(game)).toBe(true);
  });
});
