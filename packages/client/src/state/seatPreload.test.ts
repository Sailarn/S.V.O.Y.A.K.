import { describe, expect, it } from 'vitest';
import { reportToRepeat, seatPreloadAfter } from '@/state/seatPreload';

describe('seatPreloadAfter', () => {
  it("keeps each seat's latest percentage for the round", () => {
    const first = seatPreloadAfter(null, { seat: 1, roundIndex: 0, percent: 40 });

    const second = seatPreloadAfter(first, { seat: 2, roundIndex: 0, percent: 10 });

    expect(second).toEqual({ roundIndex: 0, bySeat: { 1: 40, 2: 10 } });
  });

  it('starts over when a new round begins', () => {
    const before = { roundIndex: 0, bySeat: { 1: 100, 2: 100 } };

    expect(seatPreloadAfter(before, { seat: 2, roundIndex: 1, percent: 30 })).toEqual({
      roundIndex: 1,
      bySeat: { 2: 30 },
    });
  });
});

describe('reportToRepeat', () => {
  const last = { roomId: 'room', roundIndex: 1, percent: 100, failed: 0 };

  it('says the last report again while its round is still the one played', () => {
    expect(reportToRepeat(last, { roomId: 'room', roundIndex: 1 })).toEqual(last);
  });

  it('says nothing about a round that is over, another room, or when there was nothing', () => {
    expect(reportToRepeat(last, { roomId: 'room', roundIndex: 2 })).toBeNull();
    expect(reportToRepeat(last, { roomId: 'other', roundIndex: 1 })).toBeNull();
    expect(reportToRepeat(null, { roomId: 'room', roundIndex: 1 })).toBeNull();
  });
});
