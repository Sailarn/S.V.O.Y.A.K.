import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Sample } from '@svoyak/protocol';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { gameRow, noteGame, noteGameGone, recentGames } from './gameHistory.ts';
import { closeHistory, pruneHistory } from './history.ts';
import { recordSample, samplesSince } from './samples.ts';

const NOW = Date.UTC(2026, 9, 21, 20, 0, 0);
const MINUTE_MS = 60_000;

function sample(at: number, overrides: Partial<Sample> = {}): Sample {
  return {
    at,
    connections: 1,
    rooms: 1,
    occupied: 1,
    playing: 1,
    hosts: 1,
    players: 3,
    watchers: 1,
    serverMb: 100,
    freeMb: 500,
    cpuPercent: 5,
    waitP99Ms: 1,
    waitMaxMs: 2,
    bytesOut: 1_000,
    bytesIn: 500,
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
  peakPlayers: 3,
  peakWatchers: 1,
  lastSeenAt: NOW,
  pausedHostMs: 0,
  pausedAutoMs: 0,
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

describe('a history file from before', () => {
  it('gets the columns added since, empty for the time before', () => {
    const folder = join(process.env.SVOYAK_DATA_DIR ?? '', 'metrics');
    mkdirSync(folder, { recursive: true });
    const old = new DatabaseSync(join(folder, 'history.sqlite'));
    old.exec(`create table samples (
      at integer primary key, connections integer, rooms integer, occupied integer,
      playing integer, server_mb integer, free_mb integer, cpu_percent integer,
      wait_p99_ms integer, wait_max_ms integer, bytes_out integer)`);
    old.exec('insert into samples values (1000, 4, 1, 1, 1, 100, 500, 5, 1, 2, 0)');
    old.close();

    recordSample(sample(NOW));

    expect(samplesSince(0, MINUTE_MS)).toEqual([
      expect.objectContaining({ connections: 4, players: 0 }),
      expect.objectContaining({ players: 3 }),
    ]);
  });
});
