import { describe, expect, it } from 'vitest';
import { ANSWER_SECONDS, pack, pickShown, THINK_SECONDS } from './fixture.ts';
import { clockNow, pauseGame, resumeGame } from './pause.ts';
import { PauseCause } from './pauseTotals.ts';
import { armBuzzers, resolveRace } from './race.ts';
import { startGameRecord } from './record.ts';

function armedAt(now: number) {
  const game = startGameRecord(pack, [1, 2]);
  pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2], now);
  armBuzzers(game, THINK_SECONDS, now);
  return game;
}

describe('pauseGame', () => {
  it('marks the game paused from this moment', () => {
    const game = startGameRecord(pack, [1, 2]);

    expect(pauseGame(game, 5_000)).toBe(true);
    expect(game.pausedSince).toBe(5_000);
  });

  it('refuses when the game is already paused', () => {
    const game = startGameRecord(pack, [1, 2]);
    pauseGame(game, 5_000);

    expect(pauseGame(game, 6_000)).toBe(false);
    expect(game.pausedSince).toBe(5_000);
  });
});

describe('resumeGame', () => {
  it('refuses when the game is not paused', () => {
    expect(resumeGame(startGameRecord(pack, [1, 2]), 5_000)).toBe(false);
  });

  it('forgets whose dropping off the pause was for', () => {
    const game = startGameRecord(pack, [1, 2]);
    pauseGame(game, 5_000);
    game.pausedFor = 'Оксана';

    resumeGame(game, 6_000);

    expect(game.pausedFor).toBeNull();
  });

  it("pushes the table's running think clock forward by exactly the pause", () => {
    const game = armedAt(1_000);
    pauseGame(game, 5_000);

    resumeGame(game, 12_000);

    expect(game.open?.thinkDeadline).toBe(1_000 + THINK_SECONDS * 1000 + 7_000);
    expect(game.pausedSince).toBeNull();
  });

  it("pushes the answerer's own clock forward, leaving a think clock the race already paused", () => {
    const game = armedAt(1_000);
    resolveRace(game, new Map([[1, 2_000]]), ANSWER_SECONDS, 2_000);
    pauseGame(game, 5_000);

    resumeGame(game, 12_000);

    expect(game.open?.answerDeadline).toBe(2_000 + ANSWER_SECONDS * 1000 + 7_000);
    expect(game.open?.thinkDeadline).toBe(1_000 + THINK_SECONDS * 1000);
  });

  it('moves the moment media syncs against, so a clip picks up where it stopped', () => {
    const game = armedAt(1_000);
    pauseGame(game, 5_000);

    resumeGame(game, 12_000);

    expect(game.open?.shownAt).toBe(8_000);
  });

  it('holds a false start’s lock still, and one that had already run out stays out', () => {
    const game = armedAt(1_000);
    if (!game.open) throw new Error('no question open');
    game.open.falseStartUntil = { 1: 6_000, 2: 4_000 };
    pauseGame(game, 5_000);

    resumeGame(game, 12_000);

    expect(game.open.falseStartUntil).toEqual({ 1: 13_000, 2: 4_000 });
  });

  it('keeps the lock of a player who came back a return’s lock, moved on as one', () => {
    const game = armedAt(1_000);
    if (!game.open) throw new Error('no question open');
    game.open.falseStartUntil = { 1: 6_000 };
    game.open.backUntil = { 1: 6_000 };
    pauseGame(game, 5_000);

    resumeGame(game, 12_000);

    expect(game.open.falseStartUntil).toEqual({ 1: 13_000 });
    expect(game.open.backUntil).toEqual({ 1: 13_000 });
  });

  it('leaves the board alone when no question is open', () => {
    const game = startGameRecord(pack, [1, 2]);
    pauseGame(game, 5_000);

    expect(resumeGame(game, 12_000)).toBe(true);
    expect(game.open).toBeNull();
  });
});

describe('clockNow', () => {
  it('is now while the game runs, and the pause itself while it is paused', () => {
    const game = startGameRecord(pack, [1, 2]);

    expect(clockNow(game, 9_000)).toBe(9_000);
    pauseGame(game, 5_000);
    expect(clockNow(game, 9_000)).toBe(5_000);
  });
});

describe('pause totals', () => {
  it('keeps the host’s pauses apart from the game’s own', () => {
    const game = startGameRecord(pack, [1, 2]);

    pauseGame(game, 1_000);
    resumeGame(game, 4_000);
    pauseGame(game, 10_000, PauseCause.auto);
    resumeGame(game, 11_000);

    expect(game.pausedTotals).toEqual({ host: 3_000, auto: 1_000 });
  });
});
