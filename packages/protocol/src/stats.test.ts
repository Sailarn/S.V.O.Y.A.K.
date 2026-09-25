import { describe, expect, it } from 'vitest';
import { finishedRounds, type GameStats, scoreDynamics, tallyIn, totalTally } from './stats.ts';

const stats: GameStats = {
  0: {
    tallies: { 1: { right: 2, wrong: 1, won: 500, lost: 100 } },
    scoresAfter: { 1: 400, 2: -200 },
  },
  2: {
    tallies: {
      1: { right: 1, wrong: 0, won: 1000, lost: 0 },
      2: { right: 0, wrong: 2, won: 0, lost: 700 },
    },
    scoresAfter: { 1: 1400, 2: -900 },
  },
  1: { tallies: { 2: { right: 1, wrong: 0, won: 300, lost: 0 } }, scoresAfter: null },
};

describe('tallyIn', () => {
  it('is all zeros for a seat that did nothing in the round', () => {
    expect(tallyIn(stats, 0, 2)).toEqual({ right: 0, wrong: 0, won: 0, lost: 0 });
    expect(tallyIn(stats, 5, 1)).toEqual({ right: 0, wrong: 0, won: 0, lost: 0 });
  });
});

describe('totalTally', () => {
  it('adds a seat up over every round', () => {
    expect(totalTally(stats, 1)).toEqual({ right: 3, wrong: 1, won: 1500, lost: 100 });
    expect(totalTally(stats, 2)).toEqual({ right: 1, wrong: 2, won: 300, lost: 700 });
  });
});

describe('finishedRounds', () => {
  it('lists the rounds that are over, in order', () => {
    expect(finishedRounds(stats)).toEqual([0, 2]);
  });
});

describe('scoreDynamics', () => {
  it('follows the score over the rounds that are over, in order, each change from the last', () => {
    expect(scoreDynamics(stats, 1)).toEqual([
      { round: 0, score: 400, change: 400 },
      { round: 2, score: 1400, change: 1000 },
    ]);
    expect(scoreDynamics(stats, 2)).toEqual([
      { round: 0, score: -200, change: -200 },
      { round: 2, score: -900, change: -700 },
    ]);
  });

  it('is empty before any round is over', () => {
    expect(scoreDynamics({}, 1)).toEqual([]);
  });
});
