import type { BoardRound } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { questionsPlayedIn } from '@/screens/game/EndScreen';

describe('questionsPlayedIn', () => {
  it('counts the questions whose answer was shown, across every round, final included', () => {
    const rounds: BoardRound[] = [
      {
        name: '1',
        kind: 'normal',
        themes: [
          {
            name: 'Cinema',
            questions: [
              { price: 100, played: true, opened: true },
              { price: 200, played: false },
            ],
          },
        ],
      },
      {
        name: 'FINAL',
        kind: 'final',
        themes: [{ name: 'History', questions: [{ price: 0, played: true, opened: true }] }],
      },
    ];

    expect(questionsPlayedIn(rounds)).toBe(2);
  });

  it('leaves out a final theme struck off and a cell the host took off the board', () => {
    const rounds: BoardRound[] = [
      {
        name: '1',
        kind: 'normal',
        themes: [{ name: 'Cinema', questions: [{ price: 100, played: true }] }],
      },
      {
        name: 'FINAL',
        kind: 'final',
        themes: [
          { name: 'History', questions: [{ price: 0, played: true }] },
          { name: 'Music', questions: [{ price: 0, played: true, opened: true }] },
        ],
      },
    ];

    expect(questionsPlayedIn(rounds)).toBe(1);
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
