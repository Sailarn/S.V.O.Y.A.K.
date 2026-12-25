import type { FeedEntry, FeedEvent } from '@svoyak/protocol';
import { useState } from 'react';
import { deviceStorage } from '@/lib/deviceStorage';

/** What the chat shows (D-239): everything but coming and going, what people said, the
 *  questions with their scores, or everything else that happened. */
export const CHAT_TABS = ['all', 'chat', 'scores', 'game'] as const;
export type ChatTab = (typeof CHAT_TABS)[number];

export const CHAT_TAB_KEY = 'svoyak.chatTab';

export function readChatTab(storage: Pick<Storage, 'getItem'>): ChatTab {
  const kept = storage.getItem(CHAT_TAB_KEY);
  return CHAT_TABS.find((tab) => tab === kept) ?? 'all';
}

const SCORE_EVENTS: ReadonlySet<FeedEvent> = new Set([
  'question',
  'unscored',
  'verdict',
  'verdictChanged',
  'moduleJudged',
  'moduleScore',
  'scoreChanged',
  'appealStarted',
  'appealAccepted',
  'appealRejected',
]);

/** Screens coming, going and loading: there to look up, noise among everything else. */
const CONNECTION_EVENTS: ReadonlySet<FeedEvent> = new Set(['away', 'back', 'preloaded']);

const TAB_SHOWS: Record<ChatTab, (entry: FeedEntry) => boolean> = {
  all: ({ event }) => event === undefined || !CONNECTION_EVENTS.has(event),
  chat: ({ kind }) => kind === 'chat',
  scores: ({ event }) => event !== undefined && SCORE_EVENTS.has(event),
  game: ({ event }) => event !== undefined && !SCORE_EVENTS.has(event),
};

/** Whether people write in this tab as well as read it. */
export const isTalkTab = (tab: ChatTab): boolean => tab === 'all' || tab === 'chat';

/** The lines a tab shows, of the whole feed. */
export function linesFor(feed: FeedEntry[], tab: ChatTab): FeedEntry[] {
  return feed.filter(TAB_SHOWS[tab]);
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
