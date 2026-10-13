import { FEED_KEPT, type FeedEntry } from './rooms.ts';

/** The feed a screen holds, brought up to date by the lines a room update carries — each new
 *  or changed since the update before (D-133): a line it has is replaced where it stands,
 *  a new one goes at the end, and only the newest `FEED_KEPT` are kept, as on the server. */
export function mergeFeed(feed: FeedEntry[], lines: FeedEntry[]): FeedEntry[] {
  if (lines.length === 0) return feed;
  const changed = new Map(lines.map((entry) => [entry.id, entry]));
  const updated = feed.map((entry) => {
    const replacement = changed.get(entry.id);
    changed.delete(entry.id);
    return replacement ?? entry;
  });
  return [...updated, ...changed.values()].slice(-FEED_KEPT);
}
