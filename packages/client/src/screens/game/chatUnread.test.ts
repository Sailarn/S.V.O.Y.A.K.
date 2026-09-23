import type { FeedEntry } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { latestChatAt, unreadChat } from '@/screens/game/chatUnread.ts';

const said = (at: number): FeedEntry => ({
  id: `c${at}`,
  at,
  kind: 'chat',
  who: 'Оксана',
  text: 'привіт',
});
const joined = (at: number): FeedEntry => ({
  id: `e${at}`,
  at,
  kind: 'event',
  who: 'Ігор',
  event: 'joined',
});

describe('unreadChat', () => {
  it('counts only what people said after the last thing read', () => {
    const feed = [said(1_000), joined(2_000), said(3_000), said(4_000)];

    expect(unreadChat(feed, 1_000)).toBe(2);
  });

  it('never counts the room’s own lines', () => {
    expect(unreadChat([joined(5_000), joined(6_000)], 0)).toBe(0);
  });

  it('keeps counting right once old lines have fallen off the feed', () => {
    expect(unreadChat([said(9_000), said(9_500)], 8_000)).toBe(2);
  });
});

describe('latestChatAt', () => {
  it('is when the newest thing a person said arrived', () => {
    expect(latestChatAt([said(1_000), joined(5_000), said(3_000)])).toBe(3_000);
  });

  it('is zero when nobody has said anything', () => {
    expect(latestChatAt([joined(5_000)])).toBe(0);
  });
});
