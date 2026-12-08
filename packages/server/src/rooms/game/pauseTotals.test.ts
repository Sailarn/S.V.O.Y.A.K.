import { describe, expect, it } from 'vitest';
import { addEndedPause, PauseCause, type PausedTotals, pausedTotalsAt } from './pauseTotals.ts';

interface Game {
  pausedSince: number | null;
  pauseCause?: PauseCause;
  pausedTotals?: PausedTotals;
}

describe('pausedTotalsAt', () => {
  it('counts the pause still running up to now, under its cause', () => {
    const game: Game = {
      pausedSince: 1000,
      pauseCause: PauseCause.auto,
      pausedTotals: { host: 500, auto: 0 },
    };

    const totals = pausedTotalsAt(game, 4000);

    expect(totals).toEqual({ host: 500, auto: 3000 });
  });

  it('is nothing for a game never paused', () => {
    const game: Game = { pausedSince: null };

    const totals = pausedTotalsAt(game, 4000);

    expect(totals).toEqual({ host: 0, auto: 0 });
  });
});

describe('addEndedPause', () => {
  it('adds the ending pause to its cause and forgets the cause', () => {
    const game: Game = { pausedSince: 1000, pauseCause: PauseCause.host };

    addEndedPause(game, 3000);

    expect(game).toEqual({ pausedSince: 1000, pausedTotals: { host: 2000, auto: 0 } });
  });
});
