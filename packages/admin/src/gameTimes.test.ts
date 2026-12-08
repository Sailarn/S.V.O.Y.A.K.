import type { GameRow } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { gameTimes } from '@/gameTimes';

const MINUTE = 60_000;

function game(change: Partial<GameRow>): GameRow {
  return {
    roomId: 'room',
    pin: '1234',
    name: 'Game',
    packName: 'Pack',
    createdAt: 0,
    startedAt: 0,
    endedAt: null,
    roundsTotal: 3,
    roundReached: 1,
    peakScreens: 4,
    peakPlayers: 3,
    peakWatchers: 0,
    updates: 0,
    updateBytes: 0,
    mediaBytes: 0,
    lastSeenAt: 0,
    pausedHostMs: 0,
    pausedAutoMs: 0,
    goneAt: null,
    goneHow: null,
    ...change,
  };
}

describe('gameTimes', () => {
  it('takes every pause off the time in play', () => {
    const ended = game({
      endedAt: 60 * MINUTE,
      pausedHostMs: 10 * MINUTE,
      pausedAutoMs: 5 * MINUTE,
    });

    const times = gameTimes(ended);

    expect(times).toEqual({ totalMs: 60 * MINUTE, playedMs: 45 * MINUTE });
  });

  it('runs to the last minute seen while the game has not ended', () => {
    const running = game({ lastSeenAt: 20 * MINUTE });

    const times = gameTimes(running);

    expect(times).toEqual({ totalMs: 20 * MINUTE, playedMs: 20 * MINUTE });
  });

  it('has none for a game never started', () => {
    const waiting = game({ startedAt: null });

    const times = gameTimes(waiting);

    expect(times).toBeNull();
  });
});
