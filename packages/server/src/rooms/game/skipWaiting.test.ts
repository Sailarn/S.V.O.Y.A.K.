import { describe, expect, it } from 'vitest';
import { stakeAllGame, stakeGame } from './fixture.ts';
import { passWhoCannotOutbid, placeBid } from './handover.ts';
import { skipWaiting } from './skipWaiting.ts';

const NOW = 1_000;

describe('skipping whoever has not staked', () => {
  const scores = { 1: 500, 2: 1, 3: 200 };

  it('stakes 1 for the one named and waits on for the rest', () => {
    const game = stakeAllGame([1, 2, 3]);

    expect(skipWaiting(game, { seat: 2, scores }, NOW)).toBe(true);
    expect(game.open?.stakeAll).toMatchObject({ pending: [1, 3], stakes: { 2: 1 } });
    expect(game.open?.allAnswer).toBeUndefined();
  });

  it('stakes 1 for everybody still thinking, who all still answer', () => {
    const game = stakeAllGame([1, 2, 3]);
    skipWaiting(game, { seat: 2, scores }, NOW);

    expect(skipWaiting(game, { scores }, NOW)).toBe(true);
    expect(game.open?.stakeAll?.stakes).toEqual({ 1: 1, 2: 1, 3: 1 });
    expect(game.open?.allAnswer?.pending).toEqual([1, 2, 3]);
  });

  it('stakes nothing for whoever has no points, who could win a point out of nowhere', () => {
    const game = stakeAllGame([1, 2, 3]);

    skipWaiting(game, { scores: { 1: 0, 2: -300, 3: 40 } }, NOW);

    expect(game.open?.stakeAll?.stakes).toEqual({ 1: 0, 2: 0, 3: 1 });
    expect(game.open?.allAnswer?.pending).toEqual([1, 2, 3]);
  });

  it('refuses a player who has staked already', () => {
    const game = stakeAllGame([1, 2]);
    skipWaiting(game, { seat: 2, scores }, NOW);

    expect(skipWaiting(game, { seat: 2, scores }, NOW)).toBe(false);
  });
});

describe('skipping a bidder', () => {
  const scores = { 1: 500, 2: 1000, 3: 1500 };

  it('bids the lowest there is when nobody has bid yet', () => {
    const game = stakeGame([1, 2, 3]);
    const opener = game.open?.stake?.turn[0];

    expect(skipWaiting(game, { scores }, NOW)).toBe(true);
    expect(game.open?.stake).toMatchObject({ highBid: 100, highBidder: opener });
  });

  it('passes for them once somebody has', () => {
    const game = stakeGame([1, 2, 3]);
    skipWaiting(game, { scores }, NOW);
    const slow = game.open?.stake?.turn[0];

    expect(skipWaiting(game, { scores }, NOW)).toBe(true);
    expect(game.open?.stake?.turn).not.toContain(slow);
  });

  it('has nobody to skip once the auction is won', () => {
    const game = stakeGame([1, 2]);
    skipWaiting(game, { scores: {} }, NOW);

    expect(game.open?.race?.winnerSeat).toBe(1);
    expect(skipWaiting(game, { scores: {} }, NOW)).toBe(false);
  });
});

describe('passWhoCannotOutbid', () => {
  it('puts out everybody with no more than the high bid, and keeps the rest in', () => {
    const game = stakeGame([1, 2, 3]);
    placeBid(game, { seat: 1, amount: 1000, seatScore: 1000 });

    passWhoCannotOutbid(game, { 1: 1000, 2: 1000, 3: 1500 }, NOW);

    expect(game.open?.stake?.turn).toEqual([3, 1]);
    expect(game.open?.race).toBeNull();
  });

  it('ends the auction when nobody is left to outbid an all-in', () => {
    const game = stakeGame([1, 2]);
    placeBid(game, { seat: 1, amount: 1500, seatScore: 1500 });

    passWhoCannotOutbid(game, { 1: 1500, 2: 1000 }, NOW);

    expect(game.open?.race).toEqual({ openedAt: NOW, winnerSeat: 1 });
  });

  it('puts nobody out before the first bid', () => {
    const game = stakeGame([1, 2]);

    expect(passWhoCannotOutbid(game, {}, NOW)).toBe(false);
    expect(game.open?.stake?.turn).toEqual([1, 2]);
  });
});
