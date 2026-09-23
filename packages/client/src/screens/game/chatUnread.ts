import type { FeedEntry } from '@svoyak/protocol';
import { useEffect, useState } from 'react';

/** How many things people said after `readUntil` — only people: somebody joining or a
 *  phone dropping is worth a line in the feed and nothing more. By time, not by count, so
 *  old lines falling off the feed never skew it. */
export function unreadChat(feed: FeedEntry[], readUntil: number): number {
  return feed.filter((entry) => entry.kind === 'chat' && entry.at > readUntil).length;
}

/** When the newest thing a person said arrived; zero when nobody has said anything. */
export function latestChatAt(feed: FeedEntry[]): number {
  return feed.reduce(
    (latest, entry) => (entry.kind === 'chat' && entry.at > latest ? entry.at : latest),
    0,
  );
}

/** The chat's unread count, kept by the game screen itself so it lives on while the chat —
 *  or the whole panel holding it — is folded away. Everything said before this screen
 *  opened counts as read; whatever arrives while the chat is not being read is unread. */
export function useChatUnread(feed: FeedEntry[], reading: boolean): number {
  const latest = latestChatAt(feed);
  const [readUntil, setReadUntil] = useState(latest);

  useEffect(() => {
    if (reading) setReadUntil(latest);
  }, [reading, latest]);

  return reading ? 0 : unreadChat(feed, readUntil);
}
