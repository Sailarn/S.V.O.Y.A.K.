import type { FeedEntry } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { feedLine } from '@/screens/game/feedLine.ts';

const base = { id: '1', at: 0, kind: 'event' as const, who: 'Богдан' };

describe('feedLine', () => {
  it('reads a plain event by its own name, with who did it', () => {
    const entry: FeedEntry = { ...base, event: 'paused' };

    expect(feedLine(entry)).toEqual({ key: 'feed.paused', params: { who: 'Богдан' } });
  });

  it('carries a score change from and to', () => {
    const entry: FeedEntry = {
      ...base,
      event: 'scoreChanged',
      detail: { kind: 'score', subject: 'Оксана', from: 800, to: 1200 },
    };

    expect(feedLine(entry)).toEqual({
      key: 'feed.scoreChanged',
      params: { who: 'Богдан', subject: 'Оксана', from: 800, to: 1200 },
    });
  });

  it('tells a swap of two people from a move into an empty seat', () => {
    const swap: FeedEntry = {
      ...base,
      event: 'seatsChanged',
      detail: { kind: 'seats', subject: 'Оксана', other: 'Ігор', from: 1, to: 2 },
    };
    const move: FeedEntry = {
      ...base,
      event: 'seatsChanged',
      detail: { kind: 'seats', subject: 'Оксана', other: null, from: 1, to: 3 },
    };

    expect(feedLine(swap).key).toBe('feed.seatsSwapped');
    expect(feedLine(move)).toEqual({
      key: 'feed.seatMoved',
      params: { who: 'Богдан', subject: 'Оксана', from: 1, to: 3 },
    });
  });
});
