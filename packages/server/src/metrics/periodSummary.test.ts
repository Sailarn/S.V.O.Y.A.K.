import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type GameState, noteGame } from './gameHistory.ts';
import { closeHistory } from './history.ts';
import { periodSummary } from './periodSummary.ts';

const NOW = Date.UTC(2026, 9, 21, 20, 0, 0);
const MINUTE_MS = 60_000;
const NOTHING = { updates: 0, updateBytes: 0, mediaBytes: 0 };

function game(roomId: string, overrides: Partial<GameState> = {}): GameState {
  return {
    roomId,
    pin: '123456',
    name: 'Гра',
    packName: 'Пак',
    createdAt: NOW,
    startedAt: NOW,
    endedAt: null,
    roundsTotal: 3,
    roundReached: 1,
    peakScreens: 5,
    peakPlayers: 3,
    peakWatchers: 1,
    lastSeenAt: NOW,
    pausedHostMs: 0,
    pausedAutoMs: 0,
    ...overrides,
  };
}

beforeEach(() => {
  process.env.SVOYAK_DATA_DIR = mkdtempSync(join(tmpdir(), 'svoyak-summary-'));
});

afterEach(() => closeHistory());

describe('periodSummary', () => {
  it('counts games opened, started and finished, and how long the finished ones took', () => {
    noteGame(game('a', { endedAt: NOW + 40 * MINUTE_MS }), NOTHING);
    noteGame(game('b', { peakPlayers: 5 }), NOTHING);
    noteGame(game('c', { startedAt: null }), NOTHING);

    const summary = periodSummary(NOW - MINUTE_MS);

    expect(summary).toMatchObject({
      opened: 3,
      started: 2,
      finished: 1,
      averageMinutes: 40,
      averagePlayers: 4,
    });
  });

  it('names the packs played most, most first', () => {
    noteGame(game('a', { packName: 'Рідкий' }), NOTHING);
    noteGame(game('b', { packName: 'Улюблений' }), NOTHING);
    noteGame(game('c', { packName: 'Улюблений', endedAt: NOW }), NOTHING);

    const { packs } = periodSummary(NOW - MINUTE_MS);

    expect(packs).toEqual([
      { name: 'Улюблений', games: 2, finished: 1 },
      { name: 'Рідкий', games: 1, finished: 0 },
    ]);
  });

  it('leaves out games from before the span', () => {
    noteGame(
      game('a', { createdAt: NOW - 60 * MINUTE_MS, startedAt: NOW - 60 * MINUTE_MS }),
      NOTHING,
    );

    expect(periodSummary(NOW)).toMatchObject({ opened: 0, started: 0, averageMinutes: null });
  });
});
