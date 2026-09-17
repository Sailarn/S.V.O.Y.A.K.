import type { BoardRound, SeatView } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { questionsPlayedIn, standingsOf } from './EndScreen.tsx';

function seat(overrides: Partial<SeatView>): SeatView {
  return {
    seat: 1,
    name: 'Оксана',
    pic: null,
    score: 0,
    away: false,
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

describe('questionsPlayedIn', () => {
  it('counts played cells across every round, final included', () => {
    const rounds: BoardRound[] = [
      {
        name: '1',
        kind: 'normal',
        themes: [
          {
            name: 'Cinema',
            questions: [
              { price: 100, played: true },
              { price: 200, played: false },
            ],
          },
        ],
      },
      {
        name: 'FINAL',
        kind: 'final',
        themes: [{ name: 'History', questions: [{ price: 0, played: true }] }],
      },
    ];

    expect(questionsPlayedIn(rounds)).toBe(2);
  });

  it('is zero for a game with nothing played yet', () => {
    const rounds: BoardRound[] = [
      {
        name: '1',
        kind: 'normal',
        themes: [{ name: 'Cinema', questions: [{ price: 100, played: false }] }],
      },
    ];

    expect(questionsPlayedIn(rounds)).toBe(0);
  });
});
