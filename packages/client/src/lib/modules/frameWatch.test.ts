import { describe, expect, it } from 'vitest';
import {
  cellMark,
  hasHung,
  isStarving,
  LATE_MS,
  lateTicks,
  markRunning,
  SILENT_MS,
  wasRunning,
} from '@/lib/modules/frameWatch';

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

describe('the running mark', () => {
  it('remembers the cell whose module was running, until it is cleared', () => {
    const storage = memoryStorage();
    const cell = cellMark('room-1', [0, 2, 3]);

    markRunning(storage, cell);
    const marked = wasRunning(storage, cell);
    const other = wasRunning(storage, cellMark('room-1', [0, 2, 4]));
    markRunning(storage, null);

    expect(marked).toBe(true);
    expect(other).toBe(false);
    expect(wasRunning(storage, cell)).toBe(false);
  });

  it('does without storage that throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };

    markRunning(broken, 'room-1/0/0/0');

    expect(wasRunning(broken, 'room-1/0/0/0')).toBe(false);
  });
});

describe('hasHung', () => {
  it('counts a frame as hung only once it has been silent too long', () => {
    expect(hasHung(1_000, 1_000 + SILENT_MS)).toBe(false);
    expect(hasHung(1_000, 1_001 + SILENT_MS)).toBe(true);
  });
});

describe('a module starving the page', () => {
  it("counts the game clock's late ticks in a row, and starving only after a few", () => {
    const late = { due: 0, now: LATE_MS + 1, hidden: false };
    const onTime = { due: 0, now: LATE_MS, hidden: false };

    const counts: number[] = [];
    for (const tick of [late, late, onTime, late, late, late]) {
      counts.push(lateTicks(counts.at(-1) ?? 0, tick));
    }

    expect(counts).toEqual([1, 2, 0, 1, 2, 3]);
    expect(counts.map(isStarving)).toEqual([false, false, false, false, false, true]);
  });

  it('counts nothing against a module while the page is out of sight', () => {
    expect(lateTicks(2, { due: 0, now: 60_000, hidden: true })).toBe(0);
  });
});
