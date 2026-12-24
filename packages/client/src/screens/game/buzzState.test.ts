import type { OpenQuestion } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { buzzStateFor, PRESS_SHOWN_MS, racesForAnAnswerer } from '@/screens/game/buzzState.ts';

const reveal: OpenQuestion['reveal'] = { right: ['Inception'], content: [] };
const unarmed = {
  race: null,
  lockedOut: [],
  passed: [],
  falseStartUntil: {},
  reveal: null,
  now: 5_000,
};
const armed = { ...unarmed, race: { openedAt: 1_000, winnerSeat: null } };
const wonBySeatOne = { ...unarmed, race: { openedAt: 1_000, winnerSeat: 1 } };

describe('buzzStateFor', () => {
  it('says a seat passed, for the rest of the question', () => {
    expect(buzzStateFor({ ...armed, passed: [1] }, 1)).toBe('passed');
    expect(buzzStateFor({ ...armed, passed: [1] }, 2)).toBe('armed');
  });

  it('is locked until the host arms the buzzers, when the room plays without false starts', () => {
    expect(buzzStateFor(unarmed, 1)).toBe('locked');
  });

  it('can be pressed early when the room plays with false starts — that press is the false start', () => {
    expect(buzzStateFor({ ...unarmed, falseStart: true }, 1)).toBe('early');
  });

  it('is never pressable early while the host has paused, or once the question is decided', () => {
    const reveal = { right: ['x'], content: [] };

    expect(buzzStateFor({ ...unarmed, falseStart: true, paused: true }, 1)).toBe('locked');
    expect(buzzStateFor({ ...unarmed, falseStart: true, reveal }, 1)).toBe('locked');
  });

  it('is armed while nobody has won the race yet', () => {
    expect(buzzStateFor(armed, 1)).toBe('armed');
  });

  it('is locked once the host gave up on the question while the buzzers sat armed', () => {
    expect(buzzStateFor({ ...armed, reveal }, 1)).toBe('locked');
  });

  it('is thinking for the seat that won the race, until the verdict', () => {
    expect(buzzStateFor(wonBySeatOne, 1)).toBe('thinking');
  });

  it('is won for the winning seat once the answer is revealed', () => {
    expect(buzzStateFor({ ...wonBySeatOne, reveal }, 1)).toBe('won');
  });

  it('is lost for every other seat once somebody won the race', () => {
    expect(buzzStateFor(wonBySeatOne, 2)).toBe('lost');
  });

  it('is a false start while an early press still has the button locked', () => {
    const early = { ...armed, falseStartUntil: { 1: 7_000 } };

    expect(buzzStateFor(early, 1)).toBe('penalty');
    expect(buzzStateFor({ ...unarmed, falseStartUntil: { 1: 7_000 } }, 1)).toBe('penalty');
  });

  it('opens again once the lock has run out', () => {
    expect(buzzStateFor({ ...armed, falseStartUntil: { 1: 5_000 } }, 1)).toBe('armed');
  });

  it('says somebody else won, rather than the lock, once the race is decided', () => {
    expect(buzzStateFor({ ...wonBySeatOne, falseStartUntil: { 2: 9_000 } }, 2)).toBe('lost');
  });

  it('says a wrong answer, never a false start, for a seat already judged', () => {
    expect(buzzStateFor({ ...armed, lockedOut: [1], falseStartUntil: { 1: 9_000 } }, 1)).toBe(
      'wrong',
    );
  });
});

describe('buzzStateFor for a player who was away', () => {
  it('says they were passed for being away, for the rest of the question', () => {
    expect(buzzStateFor({ ...armed, awayPassed: [1] }, 1)).toBe('away');
    expect(buzzStateFor({ ...armed, awayPassed: [1] }, 2)).toBe('armed');
  });

  it('says they are back, not a false start, while the return holds the button', () => {
    const back = { ...armed, falseStartUntil: { 1: 7_000 }, backUntil: { 1: 7_000 } };

    expect(buzzStateFor(back, 1)).toBe('back');
  });

  it('says a false start when a later early press holds the button again', () => {
    const later = { ...armed, falseStartUntil: { 1: 9_000 }, backUntil: { 1: 7_000 } };

    expect(buzzStateFor(later, 1)).toBe('penalty');
  });
});

describe('buzzStateFor while this phone has no connection', () => {
  it('waits for the line instead of inviting a press', () => {
    expect(buzzStateFor({ ...armed, online: false }, 1)).toBe('connecting');
    expect(buzzStateFor({ ...unarmed, falseStart: true, online: false }, 1)).toBe('connecting');
  });

  it('still says what the server decided', () => {
    expect(buzzStateFor({ ...wonBySeatOne, online: false }, 2)).toBe('lost');
  });
});

describe('buzzStateFor right after this phone pressed', () => {
  it('keeps the outline after an early press: it is no press of the open button', () => {
    expect(buzzStateFor({ ...unarmed, falseStart: true, pressedAt: 4_900 }, 1)).toBe('early');
  });

  it('shows the press at once, before the server has decided', () => {
    expect(buzzStateFor({ ...armed, pressedAt: 4_900 }, 1)).toBe('pressed');
  });

  it('gives the button back if no verdict came in time — a press can be lost on the way', () => {
    const late = 5_000 - PRESS_SHOWN_MS - 1;

    expect(buzzStateFor({ ...armed, pressedAt: late }, 1)).toBe('armed');
  });

  it('lets the server’s verdict win as soon as there is one', () => {
    expect(buzzStateFor({ ...wonBySeatOne, pressedAt: 4_900 }, 1)).toBe('thinking');
    expect(buzzStateFor({ ...wonBySeatOne, pressedAt: 4_900 }, 2)).toBe('lost');
  });
});

describe('buzzStateFor while the host has paused', () => {
  it('is locked instead of armed', () => {
    expect(buzzStateFor({ ...armed, paused: true }, 1)).toBe('locked');
  });

  it('still says a seat was shut out, and who is thinking', () => {
    expect(buzzStateFor({ ...armed, lockedOut: [1], paused: true }, 1)).toBe('wrong');
    expect(buzzStateFor({ ...wonBySeatOne, paused: true }, 1)).toBe('thinking');
  });
});

describe('racesForAnAnswerer', () => {
  it('races for the kinds nobody is handed the floor in', () => {
    expect(racesForAnAnswerer('simple')).toBe(true);
    expect(racesForAnAnswerer('noRisk')).toBe(false);
  });

  it('never races for a hand-over, an auction or everyone answering at once', () => {
    expect(racesForAnAnswerer('secret')).toBe(false);
    expect(racesForAnAnswerer('stake')).toBe(false);
    expect(racesForAnAnswerer('forAll')).toBe(false);
    expect(racesForAnAnswerer('stakeAll')).toBe(false);
  });
});
