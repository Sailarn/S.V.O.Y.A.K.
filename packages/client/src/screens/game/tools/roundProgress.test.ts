import { describe, expect, it } from 'vitest';
import { roundProgress } from '@/screens/game/tools/roundProgress.ts';

describe('roundProgress', () => {
  it('counts played cells against every cell in the round', () => {
    const round = {
      name: '1',
      kind: 'normal' as const,
      themes: [
        {
          name: 'A',
          questions: [
            { price: 100, played: true },
            { price: 200, played: false },
          ],
        },
        { name: 'B', questions: [{ price: 100, played: true }] },
      ],
    };

    expect(roundProgress(round)).toEqual({ played: 2, total: 3 });
  });
});
