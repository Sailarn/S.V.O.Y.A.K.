import type { ShowState } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { pickingSeat } from '@/screens/game/pickingSeat';

const ROUND_END: ShowState = { step: 'roundEnd', startedAt: 0, until: null, candidates: [] };

describe('pickingSeat', () => {
  it('marks the picker while the board waits', () => {
    const seat = pickingSeat({ pickerSeat: 2, show: null });

    expect(seat).toBe(2);
  });

  it('marks nobody on a round’s results', () => {
    const seat = pickingSeat({ pickerSeat: 2, show: ROUND_END });

    expect(seat).toBeNull();
  });

  it('marks nobody with no game', () => {
    expect(pickingSeat(null)).toBeNull();
  });
});
