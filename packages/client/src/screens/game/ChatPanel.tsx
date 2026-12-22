import type { FeedEntry, FeedEvent, VerdictOutcome } from '@svoyak/protocol';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { cn } from '@/lib/cn';
import { AwardInfo } from '@/screens/game/AwardInfo';
import { feedLine, unscoredExtras } from '@/screens/game/feedLine';
import { ModuleScoreInfo } from '@/screens/game/ModuleScoreInfo';
import { UnreadBadge } from '@/screens/game/UnreadBadge';
import { type VerdictChanging, VerdictInfo } from '@/screens/game/VerdictInfo';

/** The room's own lines each carry their kind's glyph; anything about a person is a person. */
const FEED_ICONS: Partial<Record<FeedEvent, IconName>> = {
  started: 'play',
  restarted: 'refresh-cw',
  paused: 'pause',
  resumed: 'play',
  scoreChanged: 'coins',
  seatsChanged: 'users',
  seatAdded: 'user-plus',
  seatRemoved: 'users',
  roundStarted: 'arrow-right',
  roundJumped: 'arrow-right',
  mediaSoundChanged: 'volume-2',
  falseStartChanged: 'hourglass',
  themeStruck: 'x',
  unscored: 'circle-slash',
  appealStarted: 'gavel',
  appealAccepted: 'gavel',
  appealRejected: 'gavel',
  appealRightChanged: 'gavel',
};

/** A verdict wears its outcome; everything else its kind's glyph. */
const VERDICT_ICONS: Record<VerdictOutcome, IconName> = {
  right: 'check',
  pass: 'hand',
  wrong: 'x',
};

function lineIcon(entry: FeedEntry): IconName {
  if (entry.detail?.kind === 'verdict') return VERDICT_ICONS[entry.detail.outcome];
  return FEED_ICONS[entry.event ?? 'joined'] ?? 'user';
}

function Line({ entry, changing }: { entry: FeedEntry; changing?: VerdictChanging }) {
  const { t } = useTranslation();

  if (entry.kind === 'chat') {
    return (
      <p className="text-sm/[1.35] break-words">
        <span className="font-semibold text-gold-300">{entry.who}</span>{' '}
        <span className="text-fg-secondary">{entry.text}</span>
      </p>
    );
  }

  // The room's own lines are built here, from pieces: the same event reads in three
  // languages at the same table (D-37).
  const line = feedLine(entry);
  const verdict = entry.detail?.kind === 'verdict' ? entry.detail : null;
  const unscored = entry.detail?.kind === 'unscored' ? entry.detail : null;
  const moduleScored = entry.detail?.kind === 'moduleScore' ? entry.detail : null;
  const extras = unscored ? unscoredExtras(unscored) : [];
  return (
    <p
      className={cn(
        'flex items-center gap-1.5 text-xs/[1.35] text-fg-muted',
        verdict?.outcome === 'right' && 'text-green-300',
        verdict?.outcome === 'wrong' && 'text-red-300',
        moduleScored && moduleScored.delta > 0 && 'text-green-300',
        moduleScored && moduleScored.delta < 0 && 'text-red-300',
      )}
    >
      <Icon name={lineIcon(entry)} size={12} />
      <span className="min-w-0 flex-1">
        {[line, ...extras].map((piece) => t(piece.key, piece.params)).join(' · ')}
      </span>
      {verdict ? (
        <VerdictInfo entryId={entry.id} verdict={verdict} {...(changing ? { changing } : {})} />
      ) : null}
      {moduleScored ? (
        <ModuleScoreInfo
          entryId={entry.id}
          scored={moduleScored}
          {...(changing ? { onChange: changing.onModuleScore } : {})}
        />
      ) : null}
      {unscored && changing && unscored.awarded === undefined ? (
        <AwardInfo entryId={entry.id} unscored={unscored} changing={changing} />
      ) : null}
    </p>
  );
}

/** One feed for people and for the room itself. Never taken away — collapsed it leaves a
 *  labelled launcher with its unread count in the same place. */
export function ChatPanel({
  feed,
  changing,
  open,
  onToggle,
  onSay,
  unread,
  fullScreen = false,
}: {
  feed: FeedEntry[];
  /** The host's way to change a verdict from its line (D-87); absent for everyone else. */
  changing?: VerdictChanging;
  open: boolean;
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
  const [text, setText] = useState('');
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) bottom.current?.scrollIntoView({ block: 'end' });
  }, [open]);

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
        <span className="sv-label flex-1">{t('chat.title')}</span>
        <IconButton
          icon={fullScreen ? 'x' : 'chevron-down'}
          label={t('chat.collapse')}
          variant="quiet"
          size="sm"
          onClick={onToggle}
        />
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-3 py-2">
        {feed.length === 0 ? <p className="text-xs text-fg-muted">{t('chat.empty')}</p> : null}
        {feed.map((entry) => (
          <Line key={entry.id} entry={entry} {...(changing ? { changing } : {})} />
        ))}
        <div ref={bottom} />
      </div>

      <form
        className="flex shrink-0 items-center gap-2 border-t border-line-subtle p-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim() === '') return;
          onSay(text.trim());
          setText('');
        }}
      >
        <input
          value={text}
          maxLength={300}
          placeholder={t('chat.placeholder')}
          aria-label={t('chat.placeholder')}
          onChange={(event) => setText(event.target.value)}
          // iOS scrolls the page to the field for its keyboard and may leave it there.
          onBlur={() => window.scrollTo(0, 0)}
          className={cn(
            // Anything under 16px makes iOS Safari zoom the whole page the moment it is tapped.
            'min-h-11 min-w-0 flex-1 rounded-sm border border-line bg-sunken px-2 text-base text-fg',
            'placeholder:text-fg-muted focus-visible:border-line-strong focus-visible:outline-none',
          )}
        />
        <IconButton icon="send" label={t('chat.send')} variant="solid" size="sm" type="submit" />
      </form>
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
