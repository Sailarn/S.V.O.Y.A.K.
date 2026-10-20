import { describe, expect, it } from 'vitest';
import { ANSWER_SECONDS, pack, pickShown, stakeGame, THINK_SECONDS } from './fixture.ts';
import {
  armBuzzers,
  clampBuzz,
  drawOneBuzz,
  isFalseStartLocked,
  lockFalseStart,
  passQuestion,
  resolveRace,
} from './race.ts';
import { startGameRecord } from './record.ts';
import { giveUpQuestion, judgeAnswer } from './verdict.ts';

describe('armBuzzers', () => {
  it('opens the race at the given time, and starts the think clock for this question', () => {
    const game = startGameRecord(pack, [2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);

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
    pickShown(game, pack, { themeIndex: 0, questionIndex: 2 }, [1, 2]);

    expect(armBuzzers(game, THINK_SECONDS)).toBe(false);
    expect(game.open?.race).toBeNull();
  });

  it('refuses for a forAll question — everyone already has the floor', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 4 }, [1, 2]);

    expect(armBuzzers(game, THINK_SECONDS)).toBe(false);
    expect(game.open?.race).toBeNull();
  });

  it('refuses for a stakeAll question — staking, then everyone answering, are the way in', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 1, questionIndex: 1 }, [1, 2]);

    expect(armBuzzers(game, THINK_SECONDS)).toBe(false);
    expect(game.open?.race).toBeNull();
  });

  it('refuses to arm a second time', () => {
    const game = startGameRecord(pack, [2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);
    armBuzzers(game, THINK_SECONDS, 1_000);

    expect(armBuzzers(game, THINK_SECONDS, 2_000)).toBe(false);
    expect(game.open?.race?.openedAt).toBe(1_000);
  });

  it('pushes the think deadline forward by however long the buzzers sat paused, on re-arm', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS, 1_000);
    resolveRace(game, new Map([[1, 1_050]]), ANSWER_SECONDS, 1_050);
    judgeAnswer(game, pack, [1, 2], { outcome: 'wrong' });

    armBuzzers(game, THINK_SECONDS, 5_000);

    // Paused the moment seat 1 buzzed (1_050) until this re-arm (5_000) — 3_950ms nobody
    // was actually waiting to buzz, added on top of the original deadline rather than
    // lost to it. Judging itself (1_050 → 1_100) is part of that same paused span.
    expect(game.open?.thinkDeadline).toBe(1_000 + THINK_SECONDS * 1000 + 3_950);
    expect(game.open?.pausedAt).toBeNull();
  });

  it('leaves the deadline alone on the very first arm, even though it was never paused', () => {
    const game = startGameRecord(pack, [2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);

    armBuzzers(game, THINK_SECONDS, 1_000);

    expect(game.open?.thinkDeadline).toBe(1_000 + THINK_SECONDS * 1000);
    expect(game.open?.pausedAt).toBeNull();
  });
});

describe('lockFalseStart', () => {
  function opened() {
    const game = startGameRecord(pack, [2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);
    return game;
  }

  it("locks the seat's button for a while, without shutting it out of the question", () => {
    const game = opened();

    expect(lockFalseStart(game, { seat: 2, seconds: 3, now: 1_000 })).toBe(true);
    expect(game.open?.falseStartUntil).toEqual({ 2: 4_000 });
    expect(game.open?.lockedOut).toEqual([]);
  });

  it('does not stretch a lock that is still running', () => {
    const game = opened();
    lockFalseStart(game, { seat: 2, seconds: 3, now: 1_000 });

    expect(lockFalseStart(game, { seat: 2, seconds: 3, now: 2_000 })).toBe(false);
    expect(game.open?.falseStartUntil).toEqual({ 2: 4_000 });
  });

  it('ignores a press during a question that never races for an answerer', () => {
    const game = stakeGame([1, 2]);

    expect(lockFalseStart(game, { seat: 2, seconds: 3, now: 1_000 })).toBe(false);
    expect(game.open?.falseStartUntil).toEqual({});
  });

  it('locks again for a fresh early press once the last lock has run out', () => {
    const game = opened();
    lockFalseStart(game, { seat: 2, seconds: 3, now: 1_000 });

    expect(lockFalseStart(game, { seat: 2, seconds: 3, now: 5_000 })).toBe(true);
    expect(game.open?.falseStartUntil).toEqual({ 2: 8_000 });
  });

  it('does nothing once the buzzers are already armed', () => {
    const game = opened();
    armBuzzers(game, THINK_SECONDS);

    expect(lockFalseStart(game, { seat: 2, seconds: 3, now: 1_000 })).toBe(false);
    expect(game.open?.falseStartUntil).toEqual({});
  });
});

describe('isFalseStartLocked', () => {
  it("holds a seat's press until its lock runs out", () => {
    const game = startGameRecord(pack, [2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);
    lockFalseStart(game, { seat: 2, seconds: 3, now: 1_000 });
    const open = game.open;
    if (!open) throw new Error('no open question');

    expect(isFalseStartLocked(open, 2, 3_999)).toBe(true);
    expect(isFalseStartLocked(open, 2, 4_000)).toBe(false);
    expect(isFalseStartLocked(open, 1, 1_500)).toBe(false);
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

describe('drawOneBuzz', () => {
  function armed() {
    const game = startGameRecord(pack, [1, 2, 3]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2, 3]);
    armBuzzers(game, THINK_SECONDS);
    return game;
  }
  const buzzes = new Map([
    [1, 1_050],
    [2, 1_020],
    [3, 1_200],
  ]);

  it('gives every press in the window the same chance, the earliest no more than the latest', () => {
    const game = armed();

    expect([...drawOneBuzz(game, buzzes, () => 0).keys()]).toEqual([1]);
    expect([...drawOneBuzz(game, buzzes, () => 0.5).keys()]).toEqual([2]);
    expect([...drawOneBuzz(game, buzzes, () => 0.99).keys()]).toEqual([3]);
  });

  it('never draws a seat already wrong on this question', () => {
    const game = armed();
    game.open?.lockedOut.push(1, 2);

    expect([...drawOneBuzz(game, buzzes, () => 0).keys()]).toEqual([3]);
  });

  it('draws nobody when nobody eligible pressed', () => {
    const game = armed();

    expect(drawOneBuzz(game, new Map()).size).toBe(0);
  });
});

describe('resolveRace', () => {
  it('picks the earliest buzz', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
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
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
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
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1]);
    armBuzzers(game, THINK_SECONDS);

    expect(resolveRace(game, new Map(), ANSWER_SECONDS)).toBeNull();
    expect(game.open?.race).toBeNull();
  });

  it('pauses the think clock when nothing was buzzed in time', () => {
    const game = startGameRecord(pack, [1]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1]);
    armBuzzers(game, THINK_SECONDS, 1_000);

    resolveRace(game, new Map(), ANSWER_SECONDS, 1_200);

    expect(game.open?.pausedAt).toBe(1_200);
    expect(game.open?.answerDeadline).toBeNull();
  });

  it('also pauses the think clock the instant a race resolves to a winner', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS, 1_000);

    resolveRace(game, new Map([[1, 1_050]]), ANSWER_SECONDS, 1_200);

    // Nobody is left waiting for a *new* buzz once somebody has won this one — the think
    // clock freezes right here, same as if nobody had buzzed at all.
    expect(game.open?.pausedAt).toBe(1_200);
  });

  it('gives the winner their own fresh answer deadline', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS, 1_000);

    resolveRace(game, new Map([[1, 1_050]]), ANSWER_SECONDS, 1_200);

    expect(game.open?.answerDeadline).toBe(1_200 + ANSWER_SECONDS * 1000);
  });
});

describe('passQuestion', () => {
  function simpleGame() {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    return game;
  }

  it('takes a seat out of the question, leaving the rest to try it', () => {
    const game = simpleGame();

    expect(passQuestion(game, 1, [1, 2])).toBe('passed');
    expect(game.open?.passed).toEqual([1]);
  });

  it('says so once every seated player has passed or tried', () => {
    const game = simpleGame();
    passQuestion(game, 1, [1, 2]);

    expect(passQuestion(game, 2, [1, 2])).toBe('nobodyLeft');
  });

  it('keeps a passed seat out of the race', () => {
    const game = simpleGame();
    armBuzzers(game, THINK_SECONDS, 1_000);
    passQuestion(game, 1, [1, 2]);

    expect(resolveRace(game, new Map([[1, 1_000]]), ANSWER_SECONDS, 1_100)).toBeNull();
  });

  it('refuses twice from one seat, and from the seat holding the floor', () => {
    const game = simpleGame();
    armBuzzers(game, THINK_SECONDS, 1_000);
    resolveRace(game, new Map([[2, 1_000]]), ANSWER_SECONDS, 1_100);
    passQuestion(game, 1, [1, 2]);

    expect(passQuestion(game, 1, [1, 2])).toBeNull();
    expect(passQuestion(game, 2, [1, 2])).toBeNull();
  });

  it('refuses a question with its own way in, such as a cat in the bag', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 2 }, [1, 2]);

    expect(passQuestion(game, 2, [1, 2])).toBeNull();
  });
});

describe('once the question is decided', () => {
  function openCell(cell: { themeIndex: number; questionIndex: number }, seats = [1, 2]) {
    const game = startGameRecord(pack, seats);
    pickShown(game, pack, cell, seats);
    return game;
  }

  it('refuses to arm the buzzers', () => {
    const game = openCell({ themeIndex: 0, questionIndex: 0 });
    giveUpQuestion(game, pack);

    expect(armBuzzers(game, THINK_SECONDS)).toBe(false);
    expect(game.open?.race).toBeNull();
  });

  it('never locks a seat out for a false start', () => {
    const game = openCell({ themeIndex: 0, questionIndex: 0 });
    giveUpQuestion(game, pack);

    expect(lockFalseStart(game, { seat: 1, seconds: 3, now: 1_000 })).toBe(false);
    expect(game.open?.falseStartUntil).toEqual({});
  });

  it('never gives the floor to a buzz that arrives after it', () => {
    const game = openCell({ themeIndex: 0, questionIndex: 0 });
    armBuzzers(game, THINK_SECONDS, 1_000);
    giveUpQuestion(game, pack);

    expect(resolveRace(game, new Map([[1, 1_100]]), ANSWER_SECONDS, 1_200)).toBeNull();
    expect(game.open?.race?.winnerSeat).toBeNull();
    expect(game.open?.answerDeadline).toBeNull();
  });
});
