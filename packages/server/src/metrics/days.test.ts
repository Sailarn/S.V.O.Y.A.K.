import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { count, notePeak, noteSentBytes, recentDays, resetDays } from './days.ts';

const NOON = Date.UTC(2026, 9, 21, 12, 0, 0);
const DAY_MS = 24 * 60 * 60 * 1000;

beforeEach(() => {
  process.env.SVOYAK_DATA_DIR = mkdtempSync(join(tmpdir(), 'svoyak-days-'));
  resetDays();
});

function todayCounts() {
  return recentDays()[0]?.counts;
}

describe('the days counted', () => {
  it('counts each thing on the day it happened', () => {
    count('roomsOpened', NOON);
    count('roomsOpened', NOON);
    count('roomsOpened', NOON + DAY_MS);

    expect(recentDays().map(({ day, counts }) => [day, counts.roomsOpened])).toEqual([
      ['2026-10-22', 1],
      ['2026-10-21', 2],
    ]);
  });

  it('keeps the highest a peak has been', () => {
    notePeak('peakConnections', 12, NOON);
    notePeak('peakConnections', 5, NOON);

    expect(todayCounts()?.peakConnections).toBe(12);
  });

  it('survives a restart of the server', () => {
    count('packsUploaded', NOON);

    resetDays();

    expect(todayCounts()?.packsUploaded).toBe(1);
  });

  it('adds only what the network card sent since its last reading', () => {
    noteSentBytes(1_000, NOON);
    noteSentBytes(1_500, NOON);
    noteSentBytes(1_800, NOON);

    expect(todayCounts()?.bytesOut).toBe(800);
  });

  it('takes a lower reading as the machine having restarted from zero', () => {
    noteSentBytes(10_000, NOON);
    noteSentBytes(300, NOON);

    expect(todayCounts()?.bytesOut).toBe(300);
  });

  it('keeps two months of days', () => {
    for (let day = 0; day < 70; day++) count('refused', NOON + day * DAY_MS);

    expect(recentDays()).toHaveLength(62);
  });
});
