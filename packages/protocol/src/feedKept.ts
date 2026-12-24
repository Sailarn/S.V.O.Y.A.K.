import type { FeedDetail, FeedEntry } from './feed.ts';
import { MAX_SEATS } from './rooms.ts';

// How much of the feed is kept, by the server and by every screen alike.

/** How many colours there are to tell players apart by: one for each seat a room may have. */
export const PLAYER_COLORS = MAX_SEATS;

/** How much of the feed the room carries, of what people said and of what happened each.
 *  Enough to see what went on while you were making tea, not a transcript. */
export const FEED_KEPT = 100;

const SCORE_LINES: ReadonlySet<string> = new Set<FeedDetail['kind']>([
  'question',
  'verdict',
  'moduleScore',
  'score',
]);

/** A line that moved a score, or the heading of such lines, in the game being played. */
export function isScoreLine(entry: FeedEntry): boolean {
  return !entry.closed && entry.detail !== undefined && SCORE_LINES.has(entry.detail.kind);
}

/** The feed with its oldest lines dropped past `FEED_KEPT` messages and as many events, each
 *  counted apart, so a busy game never pushes out what people said (D-229). Score lines are
 *  neither counted nor dropped: the host may change any of them all game long (D-231). */
export function trimFeed(feed: FeedEntry[]): FeedEntry[] {
  const extra = { chat: -FEED_KEPT, event: -FEED_KEPT };
  for (const entry of feed) if (!isScoreLine(entry)) extra[entry.kind] += 1;
  if (extra.chat <= 0 && extra.event <= 0) return feed;
  return feed.filter((entry) => {
    if (isScoreLine(entry)) return true;
    extra[entry.kind] -= 1;
    return extra[entry.kind] < 0;
  });
}

/** The feed a screen holds, brought up to date by the lines a room update carries — each new
 *  or changed since the update before (D-133): a line it has is replaced where it stands,
 *  a new one goes at the end, and the oldest are dropped as on the server (`trimFeed`). */
export function mergeFeed(feed: FeedEntry[], lines: FeedEntry[]): FeedEntry[] {
  if (lines.length === 0) return feed;
  const changed = new Map(lines.map((entry) => [entry.id, entry]));
  const updated = feed.map((entry) => {
    const replacement = changed.get(entry.id);
    changed.delete(entry.id);
    return replacement ?? entry;
  });
  return trimFeed([...updated, ...changed.values()]);
}
