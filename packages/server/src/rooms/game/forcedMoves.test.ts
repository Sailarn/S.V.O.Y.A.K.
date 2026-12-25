import { describe, expect, it } from 'vitest';
import { stakeAllGame, stakeGame } from './fixture.ts';
import { placeEmptyStakes, placeForcedOpening } from './forcedMoves.ts';
import { placeBid } from './handover.ts';

const NOW = 1_000;

describe('placeForcedOpening', () => {
  it.each([0, -300, 50])(
    'bids the lowest there is for a picker on %i points, below it',
    (score) => {
      const game = stakeGame([1, 2]);

      expect(placeForcedOpening(game, { 1: score, 2: 500 }, NOW)).toBe(true);
      expect(game.open?.stake).toMatchObject({ highBid: 100, highBidder: 1, turn: [2, 1] });
      expect(game.open?.race).toBeNull();
    },
  );

  it('gives the picker the question at once when nobody could outbid them', () => {
    const game = stakeGame([1, 2, 3]);

    expect(placeForcedOpening(game, { 1: 0, 2: 100, 3: -50 }, NOW)).toBe(true);
    expect(game.open?.race).toEqual({ openedAt: NOW, winnerSeat: 1 });
  });

  it('bids for a picker with exactly the lowest bid only when nobody has more', () => {
    const contested = stakeGame([1, 2]);
    const alone = stakeGame([1, 2]);

    expect(placeForcedOpening(contested, { 1: 100, 2: 500 }, NOW)).toBe(false);
    expect(placeForcedOpening(alone, { 1: 100, 2: 100 }, NOW)).toBe(true);
  });

  it('leaves the choice to a picker who has one, and to an auction already opened', () => {
    const rich = stakeGame([1, 2]);
    const opened = stakeGame([1, 2]);
    placeBid(opened, { seat: 1, amount: 100, seatScore: 500 });

    expect(placeForcedOpening(rich, { 1: 500, 2: 0 }, NOW)).toBe(false);
    expect(placeForcedOpening(opened, { 1: 0, 2: 0 }, NOW)).toBe(false);
  });
});

describe('placeEmptyStakes', () => {
  it('puts 0 down for whoever has no points, and waits on for the rest', () => {
    const game = stakeAllGame([1, 2, 3]);

    placeEmptyStakes(game, { 1: 0, 2: 300, 3: -200 });

    expect(game.open?.stakeAll).toMatchObject({ pending: [2], stakes: { 1: 0, 3: 0 } });
    expect(game.open?.allAnswer).toBeUndefined();
  });

  it('goes straight to the answers when nobody has a point to stake', () => {
    const game = stakeAllGame([1, 2]);

    placeEmptyStakes(game, {});

    expect(game.open?.stakeAll?.stakes).toEqual({ 1: 0, 2: 0 });
    expect(game.open?.allAnswer?.pending).toEqual([1, 2]);
  });

  it('leaves an auction alone', () => {
    const game = stakeGame([1, 2]);

    placeEmptyStakes(game, {});

    expect(game.open?.stake).toMatchObject({ highBid: null, turn: [1, 2] });
  });
});
