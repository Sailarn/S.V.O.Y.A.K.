import type { OpenQuestion } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { buzzStateFor, racesForAnAnswerer } from '@/screens/game/buzzState.ts';

const reveal: OpenQuestion['reveal'] = { right: ['Inception'], content: [] };
const unarmed = { race: null, lockedOut: [], falseStarts: [], reveal: null };
const armed = { ...unarmed, race: { openedAt: 1_000, winnerSeat: null } };
const wonBySeatOne = { ...unarmed, race: { openedAt: 1_000, winnerSeat: 1 } };

describe('buzzStateFor', () => {
  it('is locked until the host arms the buzzers', () => {
    expect(buzzStateFor(unarmed, 1)).toBe('locked');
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

  it('tells a false start apart from a wrong answer', () => {
    const shutOut = { ...armed, lockedOut: [1, 2], falseStarts: [1] };

    expect(buzzStateFor(shutOut, 1)).toBe('penalty');
    expect(buzzStateFor(shutOut, 2)).toBe('wrong');
  });
});

describe('buzzStateFor while the host has paused', () => {
  it('is locked instead of armed', () => {
    expect(buzzStateFor({ ...armed, paused: true }, 1)).toBe('locked');
  });

  it('still says a seat was shut out, and who is thinking', () => {
    expect(buzzStateFor({ ...armed, lockedOut: [1], falseStarts: [1], paused: true }, 1)).toBe(
      'penalty',
    );
    expect(buzzStateFor({ ...wonBySeatOne, paused: true }, 1)).toBe('thinking');
  });
});

describe('racesForAnAnswerer', () => {
  it('races for the kinds nobody is handed the floor in', () => {
    expect(racesForAnAnswerer('simple')).toBe(true);
    expect(racesForAnAnswerer('noRisk')).toBe(true);
  });

  it('never races for a hand-over, an auction or everyone answering at once', () => {
    expect(racesForAnAnswerer('secret')).toBe(false);
    expect(racesForAnAnswerer('stake')).toBe(false);
    expect(racesForAnAnswerer('forAll')).toBe(false);
    expect(racesForAnAnswerer('stakeAll')).toBe(false);
  });
});
