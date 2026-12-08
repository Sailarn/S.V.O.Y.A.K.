import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetDays } from './days.ts';
import { noteGame } from './gameHistory.ts';
import { closeHistory } from './history.ts';
import { monthSummaries } from './months.ts';
import { recordSample } from './samples.ts';

const NOW = Date.UTC(2026, 9, 21, 20, 0, 0);
const LAST_MONTH = Date.UTC(2026, 8, 30, 20, 0, 0);
const NOTHING = { updates: 0, updateBytes: 0, mediaBytes: 0 };

function sample(at: number, players: number) {
  return {
    at,
    connections: players + 2,
    rooms: 1,
    occupied: 1,
    playing: 1,
    hosts: 1,
    players,
    watchers: 1,
    serverMb: 150,
    freeMb: 400,
    cpuPercent: 20,
    waitP99Ms: 2,
    waitMaxMs: 9,
    bytesOut: 1_000,
    bytesIn: 300,
  };
}

beforeEach(() => {
  process.env.SVOYAK_DATA_DIR = mkdtempSync(join(tmpdir(), 'svoyak-months-'));
  resetDays();
});

afterEach(() => closeHistory());

describe('monthSummaries', () => {
  it('sums this month and the last apart, newest first', () => {
    recordSample(sample(NOW, 4));
    recordSample(sample(NOW + 60_000, 6));
    recordSample(sample(LAST_MONTH, 2));
    noteGame(
      {
        roomId: 'a',
        pin: '1',
        name: 'Гра',
        packName: 'Пак',
        createdAt: NOW,
        startedAt: NOW,
        endedAt: NOW + 1,
        roundsTotal: 3,
        roundReached: 3,
        peakScreens: 8,
        peakPlayers: 6,
        peakWatchers: 1,
        lastSeenAt: NOW,
        pausedHostMs: 0,
        pausedAutoMs: 0,
      },
      NOTHING,
    );

    const [october, september] = monthSummaries(NOW);

    expect(october).toMatchObject({
      month: '2026-10',
      bytesIn: 600,
      peakPeople: 8,
      gamesStarted: 1,
      gamesFinished: 1,
      minutesRecorded: 2,
    });
    expect(september).toMatchObject({ month: '2026-09', peakPeople: 4, gamesStarted: 0 });
  });
});
