import type { FeedEntry } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { linesFor, readChatTab } from '@/screens/game/chatTab';

const said: FeedEntry = { id: 'a', at: 0, kind: 'chat', who: 'Оксана', text: 'привіт' };
const happened: FeedEntry = { id: 'b', at: 1, kind: 'event', who: 'Оксана', event: 'joined' };

describe('chat tabs', () => {
  it('show everything, what people said, or what happened', () => {
    const feed = [said, happened];

    expect(linesFor(feed, 'all')).toEqual(feed);
    expect(linesFor(feed, 'chat')).toEqual([said]);
    expect(linesFor(feed, 'events')).toEqual([happened]);
  });

  it('open on the one this device chose last, or on everything', () => {
    expect(readChatTab({ getItem: () => 'events' })).toBe('events');
    expect(readChatTab({ getItem: () => 'gone' })).toBe('all');
    expect(readChatTab({ getItem: () => null })).toBe('all');
  });
});
