import type { SeatView } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { signed, standingsOf } from '@/screens/game/Results';

function seat(overrides: Partial<SeatView>): SeatView {
  return {
    seat: 1,
    name: 'Оксана',
    pic: null,
    score: 0,
    away: false,
    hidden: false,
    boundName: null,
    ready: false,
    ...overrides,
  };
}

describe('standingsOf', () => {
  it('ranks the highest score first', () => {
    const seats = [seat({ seat: 1, score: 300 }), seat({ seat: 2, score: 900 })];

    expect(standingsOf(seats).map((entry) => entry.seat)).toEqual([2, 1]);
  });

  it('leaves the original list untouched', () => {
    const seats = [seat({ seat: 1, score: 100 }), seat({ seat: 2, score: 500 })];

    standingsOf(seats);

    expect(seats.map((entry) => entry.seat)).toEqual([1, 2]);
  });
});

describe('signed', () => {
  it('reads as a change: a plus for a gain, a true minus for a loss, zero plain', () => {
    expect(signed(800)).toBe('+800');
    expect(signed(-200)).toBe('−200');
    expect(signed(0)).toBe('0');
  });
});
