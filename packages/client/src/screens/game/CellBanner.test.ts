import type { OpenQuestion } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { bannerCell } from '@/screens/game/CellBanner';

function opened(fields: Partial<OpenQuestion>): OpenQuestion {
  return { kind: 'simple', race: null, ...fields } as OpenQuestion;
}

describe('bannerCell', () => {
  it("shows the board's theme until a cat has someone to play it, then the cat's own", () => {
    const cat = { kind: 'secret' as const, secretTheme: 'Кіт у мішку' };

    const before = bannerCell(opened(cat), 'Кіно', 300);
    const after = bannerCell(
      opened({ ...cat, race: { winnerSeat: 2 } as OpenQuestion['race'] }),
      'Кіно',
      300,
    );

    expect(before.theme).toBe('Кіно');
    expect(after.theme).toBe('Кіт у мішку');
  });

  it("keeps the board's price under an auction, whatever the bids", () => {
    const auction = opened({
      kind: 'stake',
      stake: { highBid: 900 } as OpenQuestion['stake'],
    });

    expect(bannerCell(auction, 'Кіно', 300).price).toBe(300);
  });

  it('shows the price a no-risk question pays', () => {
    expect(bannerCell(opened({ kind: 'noRisk' }), 'Кіно', 300).price).toBe(600);
  });
});
