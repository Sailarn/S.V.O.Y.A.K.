import { describe, expect, it } from 'vitest';
import type { RoomRecord } from '../rooms/room.ts';
import { newTaps } from './taps.ts';

function roomWithTaps(taps: { seat: number; x: number; y: number; right: boolean }[]) {
  return {
    game: {
      roundIndex: 0,
      open: {
        themeIndex: 2,
        questionIndex: 3,
        point: { tolerance: 0.05, ratio: 2, taps },
        hostAnswer: { right: [], wrong: [], spot: { x: 0.5, y: 0.5, ratio: 2 } },
      },
    },
  } as unknown as RoomRecord;
}

describe('newTaps', () => {
  it('notes a judged tap with how far off it was, by the picture’s height', () => {
    const room = roomWithTaps([{ seat: 1, x: 0.53, y: 0.54, right: false }]);

    const notes = newTaps(room, new Set());

    expect(notes).toEqual([
      {
        round: 1,
        theme: 2,
        question: 3,
        seat: 1,
        x: 0.53,
        y: 0.54,
        right: false,
        off: 0.0721,
        tolerance: 0.05,
      },
    ]);
  });

  it('notes each tap once', () => {
    const room = roomWithTaps([{ seat: 1, x: 0.5, y: 0.5, right: true }]);
    const seen = new Set<string>();
    newTaps(room, seen);

    const again = newTaps(room, seen);

    expect(again).toEqual([]);
  });
});
