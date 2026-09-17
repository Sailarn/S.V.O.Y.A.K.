import type { OpenQuestion } from '@svoyak/protocol';
import { type CSSProperties, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import { useCountdown } from '@/lib/useCountdown';
import { mediaUrl, packEntryOf } from '@/net/packs';
import { BuzzButton, type BuzzState } from '@/screens/game/BuzzButton';

/** Under this many seconds left, the ring and the number turn the same red the buzzer's
 *  own penalty state uses — the same "running out" cue everywhere it appears. */
const URGENT_SECONDS = 5;

const VIDEO_CLASS = 'max-h-full max-w-full rounded-md';

/** A file that will not load says so, in place of a broken image icon or a silent, empty
 *  player — the question keeps going either way, it just says what happened. */
function FailedMedia() {
  const { t } = useTranslation();
  return (
    <p className="flex items-center gap-2 text-amber-300 text-sm">
      <Icon name="wifi-off" size={16} />
      {t('board.mediaFailed')}
    </p>
  );
}

function PromptItem({ packId, item }: { packId: string; item: OpenQuestion['prompt'][number] }) {
  const [failed, setFailed] = useState(false);
  const entry = packEntryOf(item);
  const url = entry ? mediaUrl(packId, entry) : item.value;
  const onError = () => setFailed(true);

  if (failed) return <FailedMedia />;

  switch (item.kind) {
    case 'image':
      return (
        <img
          src={url}
          alt=""
          onError={onError}
          className="max-h-full max-w-full rounded-md object-contain"
        />
      );
    // The `.siq` format carries no caption track for either kind — there is nothing to
    // point a <track> at yet. Both start themselves: the host or the picker choosing the
    // question is the user gesture that earns it, the same as pressing play by hand would.
    case 'audio':
      // biome-ignore lint/a11y/useMediaCaption: see above.
      return <audio controls autoPlay src={url} onError={onError} className="w-full max-w-sm" />;
    case 'video':
      // biome-ignore lint/a11y/useMediaCaption: see above.
      return <video controls autoPlay src={url} onError={onError} className={VIDEO_CLASS} />;
    // `html` is pack markup nobody's real pack uses yet; shown as plain text rather than
    // trusting a stranger's pack with `dangerouslySetInnerHTML` (D-43).
    default:
      return (
        <p className="max-w-[34ch] text-balance font-ui font-semibold text-fg desk:text-xl phone:text-md">
          {item.value}
        </p>
      );
  }
}

/** What a seated player's own buzzer shows, from the pieces the server already sends. A
 *  false start (pressed before the buzzers opened) and a wrong answer (pressed, answered,
 *  judged) both shut a seat out of the rest of this question, but they are not the same
 *  thing to the seat itself, so they read differently. Win/lose only exist once the race
 *  has a verdict, and everything before that is either waiting or live. */
function buzzStateFor(
  race: OpenQuestion['race'],
  lockedOut: number[],
  falseStarts: number[],
  seat: number,
): BuzzState {
  if (falseStarts.includes(seat)) return 'penalty';
  if (lockedOut.includes(seat)) return 'wrong';
  if (!race) return 'locked';
  if (race.winnerSeat === null) return 'armed';
  return race.winnerSeat === seat ? 'won' : 'lost';
}

/** The right answer, shown once the host's verdict has closed the question — everyone
 *  sees the same reveal at the same time, whether it was earned or the table simply ran
 *  out of tries. */
function RevealedAnswer({ packId, reveal }: { packId: string; reveal: OpenQuestion['reveal'] }) {
  const { t } = useTranslation();
  if (!reveal) return null;

  return (
    <div className="flex shrink-0 flex-col items-center gap-2 rounded-md border border-(--cell-border) bg-(--cell-bg) p-3 text-center">
      <span className="sv-label text-fg-muted">{t('board.reveal')}</span>
      {reveal.right.map((answer) => (
        <p key={answer} className="font-display font-bold text-gold-400 text-lg tracking-display">
          {answer}
        </p>
      ))}
      {reveal.content.map((item, index) => (
        // A fixed list off the pack, not one a player reorders — the identical case as
        // the prompt above.
        // biome-ignore lint/suspicious/noArrayIndexKey: see above.
        <PromptItem key={index} packId={packId} item={item} />
      ))}
    </div>
  );
}

/** The question, drawn where the board was: a cell just opened, so the table sees what it
 *  hides instead of the board underneath it. Read-only for everyone here — the host's own
 *  controls that move it forward (arm the buzzers, judge, move on) live in the side panel,
 *  in the same spot "Start the game" sits before play begins. */
export function QuestionStage({
  packId,
  category,
  value,
  prompt,
  race,
  lockedOut,
  falseStarts,
  reveal,
  mySeat,
  answerSeconds,
  onBuzz,
}: {
  packId: string;
  category: string;
  value: number;
  prompt: OpenQuestion['prompt'];
  race: OpenQuestion['race'];
  lockedOut: number[];
  falseStarts: number[];
  reveal: OpenQuestion['reveal'];
  /** Null for the host and for watchers — neither ever sees a buzzer of their own. */
  mySeat: number | null;
  /** The room's own answer clock. Two different countdowns share it: one for the buzzers
   *  being open (`race.openedAt`), one for a winner about to be judged (`race.judgeBy`) —
   *  never both at once, so one ring and one number carry either. Informational only, the
   *  same as the design calls for until the host's own pause/add-time controls exist
   *  (Stage 4). */
  answerSeconds: number;
  onBuzz: () => void;
}) {
  const buzzing = race !== null && race.winnerSeat === null;
  const judging = race?.winnerSeat != null && !reveal;
  const deadline = buzzing ? race.openedAt + answerSeconds * 1000 : judging ? race.judgeBy : null;
  const countdown = useCountdown(deadline, answerSeconds * 1000);
  const urgent = countdown !== null && countdown.secondsLeft <= URGENT_SECONDS;
  const ringStyle = countdown
    ? ({
        '--timer-pct': countdown.pct,
        '--timer-color': urgent ? 'var(--red-400)' : 'var(--accent)',
      } as CSSProperties)
    : undefined;

  return (
    <div
      className={cn('flex h-full min-h-0 w-full flex-col gap-3', countdown && 'sv-timer-ring')}
      style={ringStyle}
    >
      <div className="flex shrink-0 items-center gap-3 border-line-subtle border-b pb-2">
        <span className="flex-1 truncate font-ui font-bold text-fg-secondary text-sm uppercase tracking-wide">
          {category}
        </span>
        {countdown ? (
          <span
            className={cn(
              'font-mono font-bold text-lg tabular-nums',
              urgent ? 'text-red-400' : 'text-fg-secondary',
            )}
          >
            {countdown.secondsLeft}
          </span>
        ) : null}
        <span className="font-mono font-bold text-2xl text-gold-400 tabular-nums">{value}</span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-y-auto p-2 text-center">
        {prompt.map((item, index) => (
          // A question's prompt is a fixed list from the pack, not a list a player can
          // reorder — its own position in that list is a stable key.
          // biome-ignore lint/suspicious/noArrayIndexKey: see above.
          <PromptItem key={index} packId={packId} item={item} />
        ))}
      </div>
      <RevealedAnswer packId={packId} reveal={reveal} />
      {mySeat !== null ? (
        <BuzzButton state={buzzStateFor(race, lockedOut, falseStarts, mySeat)} onPress={onBuzz} />
      ) : null}
    </div>
  );
}
