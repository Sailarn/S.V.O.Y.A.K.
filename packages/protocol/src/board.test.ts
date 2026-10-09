import { describe, expect, it } from 'vitest';
import { isCellLocked } from './board.ts';
import type { BoardTheme } from './game.ts';

function theme(played: boolean[], sequential: boolean): BoardTheme {
  return {
    name: 'T',
    ...(sequential ? { sequential: true as const } : {}),
    questions: played.map((each, index) => ({ price: (index + 1) * 100, played: each })),
  };
}

describe('isCellLocked', () => {
  it('opens only the first question still on the board of a theme played in order', () => {
    const inOrder = theme([true, true, false, false], true);

    expect([0, 1, 2, 3].map((index) => isCellLocked(inOrder, index))).toEqual([
      false,
      false,
      false,
      true,
    ]);
  });

  it('opens the next once the ones before are off the board, whichever way they left', () => {
    const resumed = theme([true, true, true, false, false], true);

    expect(isCellLocked(resumed, 3)).toBe(false);
    expect(isCellLocked(resumed, 4)).toBe(true);
  });

  it('locks nothing in an ordinary theme', () => {
    const ordinary = theme([false, false, false], false);

    expect([0, 1, 2].map((index) => isCellLocked(ordinary, index))).toEqual([false, false, false]);
  });
});
