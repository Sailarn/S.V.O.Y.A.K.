import type { FeedEntry } from '@svoyak/protocol';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { TabStrip } from '@/components/core/TabStrip';
import { ChatField } from '@/screens/game/ChatField';
import { ChatLine } from '@/screens/game/ChatLine';
import { CHAT_TABS, type ChatTab, isTalkTab, linesFor } from '@/screens/game/chatTab';
import { byQuestion, inOrder, seatsWithoutLine } from '@/screens/game/feedGroups';
import { headingOf } from '@/screens/game/finishedLines';
import type { ScoreChanging } from '@/screens/game/scoreChange';
import { UnreadBadge } from '@/screens/game/UnreadBadge';
import { useFollowNewest } from '@/screens/game/useFollowNewest';

/** What people said and what happened in the room, together or apart. Never taken away:
 *  collapsed it leaves a labelled launcher with its unread count in the same place. */
export function ChatPanel({
  feed,
  finished,
  changing,
  open,
  tab,
  onTab,
  onToggle,
  onSay,
  unread,
  fullScreen = false,
}: {
  feed: FeedEntry[];
  /** The questions that can be looked at again, by their headings (D-240), and the way to. */
  finished: { headings: ReadonlySet<string>; onOpen: (heading: string) => void };
  /** The host's way to change scores from their lines (D-231); absent for everyone else. */
  changing?: ScoreChanging;
  open: boolean;
  tab: ChatTab;
  onTab: (tab: ChatTab) => void;
  /** What people said that has not been read — kept by the game screen (`useChatUnread`),
   *  so it outlives the chat being folded away. */
  unread: number;
  onToggle: () => void;
  onSay: (text: string) => void;
  /** On a phone the open chat takes the whole screen — the table is not where a player
   *  reads and types — and closes back to its launcher. */
  fullScreen?: boolean;
}) {
  const { t } = useTranslation();
  const list = useRef<HTMLDivElement>(null);
  const lines = linesFor(feed, tab);
  const placed = tab === 'scores' ? byQuestion(lines) : inOrder(lines);
  const changingAt = ({ id, detail }: FeedEntry) => {
    if (!changing) return {};
    if (detail?.kind !== 'question') return { changing };
    const seats = seatsWithoutLine(changing.seats, { feed, heading: id });
    return { changing: { ...changing, seats } };
  };
  const openingOf = (entry: FeedEntry) => {
    const heading = headingOf(entry);
    if (heading === undefined || !finished.headings.has(heading)) return {};
    return { onOpenQuestion: () => finished.onOpen(heading) };
  };
  const { onScroll, follow } = useFollowNewest(list, {
    view: open ? tab : '',
    newest: lines.at(-1)?.id,
  });

  if (!open) {
    return (
      <button
        type="button"
        onClick={onToggle}
        className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-line bg-surface-1 px-3 text-sm font-semibold text-fg-secondary hover:border-line-strong hover:text-fg"
      >
        <Icon name="message-square" size={16} />
        {t('chat.title')}
        <UnreadBadge count={unread} />
      </button>
    );
  }

  const chat = (
    <section className="flex min-h-30 flex-1 flex-col overflow-hidden rounded-md border border-line-subtle bg-surface-1">
      <header className="flex shrink-0 items-center gap-2 border-b border-line-subtle px-3 py-2 text-fg-secondary">
        <Icon name="message-square" size={14} />
        <TabStrip
          className="flex-1 border-b-0 pb-0"
          tabs={CHAT_TABS.map((each) => ({
            tab: each,
            label: `chat.tabs.${each}`,
            ...(each === 'chat' ? { badge: <UnreadBadge count={unread} /> } : {}),
          }))}
          tab={tab}
          onTab={onTab}
        />
        <IconButton
          icon={fullScreen ? 'x' : 'chevron-down'}
          label={t('chat.collapse')}
          variant="quiet"
          size="sm"
          onClick={onToggle}
        />
      </header>

      <div
        ref={list}
        onScroll={onScroll}
        className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-3 py-2"
      >
        {lines.length === 0 ? (
          <p className="text-fg-muted text-xs">
            {t(tab === 'chat' ? 'chat.noMessages' : 'chat.empty')}
          </p>
        ) : null}
        {placed.map(({ entry, nested }) => (
          <ChatLine
            key={entry.id}
            entry={entry}
            nested={nested}
            timed={tab === 'game'}
            {...changingAt(entry)}
            {...openingOf(entry)}
          />
        ))}
      </div>

      {isTalkTab(tab) ? (
        <ChatField
          onSay={(text) => {
            follow();
            onSay(text);
          }}
        />
      ) : null}
    </section>
  );

  return fullScreen ? (
    <div
      role="dialog"
      aria-label={t('chat.title')}
      className="fixed inset-0 z-40 flex flex-col bg-room pt-[calc(env(safe-area-inset-top)+0.5rem)] pr-[calc(env(safe-area-inset-right)+0.5rem)] pb-[calc(env(safe-area-inset-bottom)+0.5rem)] pl-[calc(env(safe-area-inset-left)+0.5rem)]"
    >
      {chat}
    </div>
  ) : (
    chat
  );
}
