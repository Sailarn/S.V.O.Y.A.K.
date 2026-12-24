import type { FeedEntry } from '@svoyak/protocol';
import { useState } from 'react';
import { deviceStorage } from '@/lib/deviceStorage';

/** What the chat shows (D-229): everything, what people said, or what happened. */
export const CHAT_TABS = ['all', 'chat', 'events'] as const;
export type ChatTab = (typeof CHAT_TABS)[number];

export const CHAT_TAB_KEY = 'svoyak.chatTab';

export function readChatTab(storage: Pick<Storage, 'getItem'>): ChatTab {
  const kept = storage.getItem(CHAT_TAB_KEY);
  return CHAT_TABS.find((tab) => tab === kept) ?? 'all';
}

/** The lines a tab shows, of the whole feed. */
export function linesFor(feed: FeedEntry[], tab: ChatTab): FeedEntry[] {
  if (tab === 'all') return feed;
  return feed.filter((entry) => (entry.kind === 'chat') === (tab === 'chat'));
}

/** The tab this device last chose, and the way to choose another. */
export function useChatTab(): [ChatTab, (tab: ChatTab) => void] {
  const [tab, setTab] = useState(() => readChatTab(deviceStorage()));
  const choose = (chosen: ChatTab) => {
    setTab(chosen);
    try {
      window.localStorage.setItem(CHAT_TAB_KEY, chosen);
    } catch {
      // Without storage the choice still holds until the page reloads.
    }
  };
  return [tab, choose];
}
