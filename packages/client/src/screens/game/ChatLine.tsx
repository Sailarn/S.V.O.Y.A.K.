import type { FeedEntry, FeedEvent, VerdictOutcome } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import { AwardInfo } from '@/screens/game/AwardInfo';
import { feedLine, unscoredExtras } from '@/screens/game/feedLine';
import { type LineMark, markedParams, marksIn } from '@/screens/game/feedMarks';
import { type LineTone, lineTone } from '@/screens/game/feedTone';
import { ModuleScoreInfo } from '@/screens/game/ModuleScoreInfo';
import { playerColorClass, speakerClass } from '@/screens/game/playerColor';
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

/** One line of the chat: what a person said, or what happened in the room. */
export function ChatLine({ entry, changing }: { entry: FeedEntry; changing?: VerdictChanging }) {
  const { t } = useTranslation();

  if (entry.kind === 'chat') {
    return (
      <p className="break-words text-sm/[1.35]">
        <span className={cn('font-semibold', speakerClass(entry))}>{entry.who}</span>{' '}
        <span className="text-fg">{entry.text}</span>
      </p>
    );
  }

  // The room's own lines are built here, from pieces: the same event reads in three
  // languages at the same table (D-37).
  const { detail } = entry;
  const verdict = detail?.kind === 'verdict' ? detail : null;
  const unscored = detail?.kind === 'unscored' ? detail : null;
  const moduleScored = detail?.kind === 'moduleScore' ? detail : null;
  const pieces = [feedLine(entry), ...(unscored ? unscoredExtras(unscored) : [])];
  const marks = marksIn(
    pieces.map((piece) => String(t(piece.key, markedParams(piece)))).join(' · '),
  );
  const words = <MarkedText marks={marks} colors={entry.colors} />;
  const tone = lineTone(entry);

  if (tone === 'divider') {
    return (
      <div className="flex items-center gap-2 py-1 text-fg text-xs/[1.35]">
        <span className="h-px min-w-3 flex-1 bg-fg" />
        <Icon name={lineIcon(entry)} size={12} />
        <p className="max-w-[75%] break-words text-center">{words}</p>
        <span className="h-px min-w-3 flex-1 bg-fg" />
      </div>
    );
  }
  return (
    <p className={cn('flex items-center gap-1.5 text-xs/[1.35]', TONES[tone])}>
      <Icon name={lineIcon(entry)} size={12} />
      <span className="min-w-0 flex-1">{words}</span>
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
