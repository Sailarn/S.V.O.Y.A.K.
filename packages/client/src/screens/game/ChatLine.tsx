import type { FeedEntry, FeedEvent, VerdictOutcome } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import { AwardInfo } from '@/screens/game/AwardInfo';
import { feedLine, unscoredExtras } from '@/screens/game/feedLine';
import { type LineMark, markedParams, marksIn } from '@/screens/game/feedMarks';
import { lineTime } from '@/screens/game/feedTime';
import { type LineTone, lineTone } from '@/screens/game/feedTone';
import { playerColorClass, speakerClass } from '@/screens/game/playerColor';
import { ScoreLineInfo } from '@/screens/game/ScoreLineInfo';
import { type ScoreChanging, scoreDetailOf } from '@/screens/game/scoreChange';

/** The room's own lines each carry their kind's glyph; anything about a person is a person. */
const FEED_ICONS: Partial<Record<FeedEvent, IconName>> = {
  started: 'play',
  restarted: 'refresh-cw',
  paused: 'pause',
  resumed: 'play',
  scoreChanged: 'coins',
  verdictChanged: 'coins',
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
  const { detail } = entry;
  if ((detail?.kind === 'verdict' || detail?.kind === 'moduleScore') && detail.outcome) {
    return VERDICT_ICONS[detail.outcome];
  }
  return FEED_ICONS[entry.event ?? 'joined'] ?? 'user';
}

const TONES: Record<Exclude<LineTone, 'divider'>, string> = {
  up: 'text-green-300',
  down: 'text-red-300',
  attention: 'text-amber-300',
  appeal: 'text-violet-300',
  quiet: 'text-fg-muted',
};

/** An event's words with the names and points in them bold, a player's name in their own
 *  colour. */
function MarkedText({ marks, colors }: { marks: LineMark[]; colors: FeedEntry['colors'] }) {
  return marks.map(({ text, mark }, index) =>
    mark ? (
      <b
        // The pieces of one finished sentence never move.
        // biome-ignore lint/suspicious/noArrayIndexKey: see above.
        key={index}
        className={mark === 'name' ? playerColorClass(colors?.[text]) : 'tabular-nums'}
      >
        {text}
      </b>
    ) : (
      text
    ),
  );
}

function LineTime({ time }: { time: string }) {
  return <time className="shrink-0 text-fg-muted tabular-nums">{time}</time>;
}

/** One line of the chat: what a person said, or what happened in the room. */
export function ChatLine({
  entry,
  nested = false,
  timed = false,
  changing,
  onOpenQuestion,
}: {
  entry: FeedEntry;
  /** It stands under its question's heading. */
  nested?: boolean;
  /** It shows when it was written; otherwise only on pointing at it. */
  timed?: boolean;
  /** The host's way to change scores from here; `seats` are those the line can still give
   *  points to. */
  changing?: ScoreChanging;
  /** Looks at the line's question again (D-240), once it is over. */
  onOpenQuestion?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const time = lineTime(entry.at, i18n.language);

  if (entry.kind === 'chat') {
    return (
      <p title={time} className="break-words text-sm/[1.35]">
        <span className={cn('font-semibold', speakerClass(entry))}>{entry.who}</span>{' '}
        <span className="text-fg">{entry.text}</span>
      </p>
    );
  }

  // The room's own lines are built here, from pieces: the same event reads in three
  // languages at the same table (D-37).
  const { detail } = entry;
  const scored = scoreDetailOf(detail);
  const pieces = [feedLine(entry), ...(detail?.kind === 'unscored' ? unscoredExtras(detail) : [])];
  const mayChange = changing && !entry.closed ? { changing } : {};
  const marks = marksIn(
    pieces.map((piece) => String(t(piece.key, markedParams(piece)))).join(' · '),
  );
  const words = <MarkedText marks={marks} colors={entry.colors} />;
  const tone = lineTone(entry);

  if (tone === 'divider') {
    return (
      <div title={time} className="flex items-center gap-2 py-1 text-fg text-xs/[1.35]">
        {timed ? <LineTime time={time} /> : null}
        <span className="h-px min-w-3 flex-1 bg-fg" />
        <Icon name={lineIcon(entry)} size={12} />
        <p className="max-w-[75%] break-words text-center">{words}</p>
        <span className="h-px min-w-3 flex-1 bg-fg" />
      </div>
    );
  }
  if (detail?.kind === 'question') {
    return (
      <p
        title={time}
        className="flex items-center gap-1.5 pt-1 font-semibold text-fg-secondary text-xs/[1.35]"
      >
        <span className="min-w-0 flex-1">{words}</span>
        {onOpenQuestion ? (
          <button
            type="button"
            aria-label={t('finished.open')}
            title={t('finished.open')}
            onClick={onOpenQuestion}
            className="flex size-5 cursor-pointer items-center justify-center rounded-full text-fg-muted hover:bg-white/8 hover:text-fg"
          >
            <Icon name="eye" size={12} />
          </button>
        ) : null}
        {mayChange.changing && detail.over && mayChange.changing.seats.length > 0 ? (
          <AwardInfo entryId={entry.id} question={detail} changing={mayChange.changing} />
        ) : null}
      </p>
    );
  }
  return (
    <p
      title={time}
      className={cn('flex items-center gap-1.5 text-xs/[1.35]', TONES[tone], nested ? 'pl-3' : '')}
    >
      {timed ? <LineTime time={time} /> : null}
      <Icon name={lineIcon(entry)} size={12} />
      <span className="min-w-0 flex-1">{words}</span>
      {scored ? (
        <ScoreLineInfo
          entry={entry}
          detail={scored}
          {...mayChange}
          {...(onOpenQuestion ? { onOpenQuestion } : {})}
        />
      ) : null}
    </p>
  );
}
