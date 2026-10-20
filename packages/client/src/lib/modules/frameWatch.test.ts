import { describe, expect, it } from 'vitest';
import { cellMark, hasHung, markRunning, SILENT_MS, wasRunning } from '@/lib/modules/frameWatch';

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
