import { describe, expect, it } from 'vitest';
import { FEED_KEPT, type FeedEntry, mergeFeed } from './feed.ts';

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
