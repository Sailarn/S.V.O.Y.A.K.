import type { FeedEntry, FeedEvent } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { linesFor, readChatTab } from '@/screens/game/chatTab';

const said: FeedEntry = { id: 'a', at: 0, kind: 'chat', who: 'Оксана', text: 'привіт' };
const line = (id: string, event: FeedEvent): FeedEntry => ({
  id,
  at: 1,
  kind: 'event',
  who: 'Оксана',
  event,
});
const scored = line('b', 'verdict');
const played = line('c', 'roundStarted');
const dropped = line('d', 'away');
const loaded = line('e', 'preloaded');

describe('chat tabs', () => {
  it('show what people said, the scores, and the rest of the game', () => {
    const feed = [said, scored, played, dropped, loaded];

    expect(linesFor(feed, 'chat')).toEqual([said]);
    expect(linesFor(feed, 'scores')).toEqual([scored]);
    expect(linesFor(feed, 'game')).toEqual([played, dropped, loaded]);
  });

  it('leave connections and loading out of everything', () => {
    expect(linesFor([said, scored, played, dropped, loaded], 'all')).toEqual([
      said,
      scored,
      played,
    ]);
  });

  it('open on the one this device chose last, or on everything', () => {
    expect(readChatTab({ getItem: () => 'scores' })).toBe('scores');
    expect(readChatTab({ getItem: () => 'events' })).toBe('all');
    expect(readChatTab({ getItem: () => null })).toBe('all');
  });
});
