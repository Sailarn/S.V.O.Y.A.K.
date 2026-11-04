import { describe, expect, it } from 'vitest';
import type { RoomRecord } from '../rooms/room.ts';
import { AFTER_END_MS, untilGameEnds } from './ended.ts';
import type { RoomLogs } from './writer.ts';

function recording(): { logs: RoomLogs; noted: string[] } {
  const noted: string[] = [];
  return {
    noted,
    logs: { note: (roomId) => noted.push(roomId), stop: async () => undefined },
  };
}

function roomEndedAt(endedAt: number | null): RoomRecord {
  return { endedAt } as RoomRecord;
}

describe('untilGameEnds', () => {
  it('notes a room whose game is still going', () => {
    const { logs, noted } = recording();

    untilGameEnds(
      logs,
      () => roomEndedAt(null),
      () => 1_000_000,
    ).note('r', {});

    expect(noted).toEqual(['r']);
  });

  it('notes a room in the minute after its game ended', () => {
    const { logs, noted } = recording();

    untilGameEnds(
      logs,
      () => roomEndedAt(0),
      () => AFTER_END_MS,
    ).note('r', {});

    expect(noted).toEqual(['r']);
  });

  it('notes nothing more once that minute is over', () => {
    const { logs, noted } = recording();

    untilGameEnds(
      logs,
      () => roomEndedAt(0),
      () => AFTER_END_MS + 1,
    ).note('r', {});

    expect(noted).toEqual([]);
  });
});
