import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Sample } from '@svoyak/protocol';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  closeHistory,
  gameRow,
  noteGame,
  noteGameGone,
  pruneHistory,
  recentGames,
  recordSample,
  samplesSince,
} from './history.ts';

const NOW = Date.UTC(2026, 9, 21, 20, 0, 0);
const MINUTE_MS = 60_000;

function sample(at: number, overrides: Partial<Sample> = {}): Sample {
  return {
    at,
    connections: 1,
    rooms: 1,
    occupied: 1,
    playing: 1,
    serverMb: 100,
    freeMb: 500,
    cpuPercent: 5,
    waitP99Ms: 1,
    waitMaxMs: 2,
    bytesOut: 1_000,
    ...overrides,
  };
}

const GAME = {
  roomId: 'room-a',
  pin: '123456',
  name: 'Гра',
  packName: 'Пак',
  createdAt: NOW,
  startedAt: NOW,
  endedAt: null,
  roundsTotal: 4,
  roundReached: 1,
  peakScreens: 5,
  lastSeenAt: NOW,
};

beforeEach(() => {
  process.env.SVOYAK_DATA_DIR = mkdtempSync(join(tmpdir(), 'svoyak-history-'));
});

afterEach(() => closeHistory());

describe('samples', () => {
  it('gathers minutes into buckets: the busiest moment, the traffic summed', () => {
    recordSample(sample(NOW, { connections: 3 }));
    recordSample(sample(NOW + MINUTE_MS, { connections: 9 }));

    const [bucket] = samplesSince(NOW, 5 * MINUTE_MS);

    expect(bucket).toMatchObject({ connections: 9, bytesOut: 2_000 });
  });

  it('drops minutes older than three months', () => {
    recordSample(sample(NOW));

    pruneHistory(NOW + 91 * 24 * 60 * MINUTE_MS);

    expect(samplesSince(0, MINUTE_MS)).toEqual([]);
  });
});

describe('games', () => {
  it('adds what a game spends, minute after minute, and keeps its highest screen count', () => {
    noteGame(GAME, { updates: 10, updateBytes: 1_000, mediaBytes: 5_000 });
    noteGame(
      { ...GAME, peakScreens: 3, roundReached: 2 },
      { updates: 5, updateBytes: 500, mediaBytes: 0 },
    );

    expect(gameRow('room-a')).toMatchObject({
      updates: 15,
      updateBytes: 1_500,
      mediaBytes: 5_000,
      peakScreens: 5,
      roundReached: 2,
    });
  });

  it('remembers how a game went, after its room is gone', () => {
    noteGame(GAME, { updates: 0, updateBytes: 0, mediaBytes: 0 });

    noteGameGone('room-a', 'owner', NOW + MINUTE_MS);

    expect(recentGames(10)[0]).toMatchObject({ goneAt: NOW + MINUTE_MS, goneHow: 'owner' });
  });
});
