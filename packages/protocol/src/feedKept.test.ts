import { describe, expect, it } from 'vitest';
import type { FeedDetail, FeedEntry } from './feed.ts';
import { FEED_KEPT, mergeFeed, trimFeed } from './feedKept.ts';

function line(id: string, text = id): FeedEntry {
  return { id, at: 0, kind: 'chat', who: 'Оксана', text };
}

describe('mergeFeed', () => {
  it('adds new lines at the end, in the order they came', () => {
    const merged = mergeFeed([line('a')], [line('b'), line('c')]);

    expect(merged.map((entry) => entry.id)).toEqual(['a', 'b', 'c']);
  });

  it('replaces a line it already has where it stands', () => {
    const merged = mergeFeed([line('a'), line('b')], [line('a', 'changed')]);

    expect(merged).toEqual([line('a', 'changed'), line('b')]);
  });

  it('keeps only as many lines as the room does, the newest', () => {
    const many = Array.from({ length: FEED_KEPT }, (_, index) => line(`old-${index}`));

    const merged = mergeFeed(many, [line('new')]);

    expect(merged).toHaveLength(FEED_KEPT);
    expect(merged.at(-1)?.id).toBe('new');
    expect(merged[0]?.id).toBe('old-1');
  });

  it('counts what people said apart from what happened, as the room does', () => {
    const many = Array.from(
      { length: FEED_KEPT },
      (_, index): FeedEntry => ({ ...line(`event-${index}`), kind: 'event' }),
    );

    const merged = mergeFeed([line('said'), ...many], [{ ...line('new'), kind: 'event' }]);

    expect(merged).toHaveLength(FEED_KEPT + 1);
    expect(merged.slice(0, 2).map((entry) => entry.id)).toEqual(['said', 'event-1']);
  });

  it('hands back the same list when nothing changed', () => {
    const feed = [line('a')];

    expect(mergeFeed(feed, [])).toBe(feed);
  });
});

describe('trimFeed', () => {
  const detail: FeedDetail = {
    kind: 'score',
    subject: 'Оксана',
    seat: 1,
    round: 0,
    from: 0,
    to: 9,
  };
  const events = Array.from(
    { length: FEED_KEPT + 5 },
    (_, index): FeedEntry => ({ ...line(`event-${index}`), kind: 'event' }),
  );

  it('keeps every score line of the game, however long ago it was', () => {
    const score: FeedEntry = { ...line('score'), kind: 'event', detail };

    const kept = trimFeed([score, ...events]);

    expect(kept).toHaveLength(FEED_KEPT + 1);
    expect(kept[0]?.id).toBe('score');
  });

  it('drops one that can no longer be changed like any event', () => {
    const closed: FeedEntry = { ...line('closed'), kind: 'event', detail, closed: true };

    const kept = trimFeed([closed, ...events]);

    expect(kept).toHaveLength(FEED_KEPT);
    expect(kept[0]?.id).toBe('event-5');
  });
});
