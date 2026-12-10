import type { OpenQuestion } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { noteLatePress, recordPresses } from './presses.ts';

function raced(): OpenQuestion {
  return { race: { openedAt: 1_000, winnerSeat: null } } as unknown as OpenQuestion;
}

describe('recordPresses', () => {
  it('keeps every collected press as milliseconds after the buzzers opened', () => {
    const open = raced();

    recordPresses(
      open,
      new Map([
        [0, 1_420],
        [2, 1_515.6],
      ]),
    );

    expect(open.presses).toEqual({ 0: 420, 2: 516 });
  });
});

describe('noteLatePress', () => {
  it('adds a press that came after the race was won', () => {
    const open = raced();
    recordPresses(open, new Map([[0, 1_420]]));

    const changed = noteLatePress(open, 1, 1_900);

    expect(changed).toBe(true);
    expect(open.presses).toEqual({ 0: 420, 1: 900 });
  });

  it('keeps a seat’s first press only', () => {
    const open = raced();
    recordPresses(open, new Map([[0, 1_420]]));

    const changed = noteLatePress(open, 0, 1_900);

    expect(changed).toBe(false);
    expect(open.presses).toEqual({ 0: 420 });
  });
});
