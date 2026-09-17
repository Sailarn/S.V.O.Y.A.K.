import type { OpenQuestion } from '@svoyak/protocol';
import { type CSSProperties, type SyntheticEvent, useState } from 'react';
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

/** Seeks a freshly loaded clip to where it ought to be by now, so a viewer whose connection
 *  loaded it a beat late still lands close to the same frame everyone else is watching,
 *  rather than starting over from zero. `syncAt` is the one moment every viewer shares —
 *  when the question itself opened — so this only ever runs once, right as playback would
 *  otherwise begin at the start. */
function syncToNow(element: HTMLMediaElement, syncAt: number): void {
  const elapsed = (Date.now() - syncAt) / 1000;
  if (elapsed > 0 && Number.isFinite(element.duration) && elapsed < element.duration) {
    element.currentTime = elapsed;
  }
}

function PromptItem({
  packId,
  item,
  syncAt,
}: {
  packId: string;
  item: OpenQuestion['prompt'][number];
  /** When this question opened, for video/audio to catch up to — omitted for the revealed
   *  answer's own media, which has no shared "everyone is watching this live" moment. */
  syncAt?: number;
}) {
  const [failed, setFailed] = useState(false);
  const entry = packEntryOf(item);
  const url = entry ? mediaUrl(packId, entry) : item.value;
  const onError = () => setFailed(true);
  const onLoadedMetadata = (event: SyntheticEvent<HTMLMediaElement>) => {
    if (syncAt !== undefined) syncToNow(event.currentTarget, syncAt);
  };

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
      return (
        // biome-ignore lint/a11y/useMediaCaption: see above.
        <audio
          controls
          autoPlay
          src={url}
          onError={onError}
          onLoadedMetadata={onLoadedMetadata}
          className="w-full max-w-sm"
        />
      );
    case 'video':
      return (
        // biome-ignore lint/a11y/useMediaCaption: see above.
        <video
          controls
          autoPlay
          src={url}
          onError={onError}
          onLoadedMetadata={onLoadedMetadata}
          className={VIDEO_CLASS}
        />
      );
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

/** Kinds where a buzzer race decides who gets the floor — `secret`, `stake` and `forAll`
 *  all reach it some other way (a hand-over, an auction, or simply everyone at once), so
 *  nobody there ever had a race to lose and no seat but a `secret`/`stake` winner sees a
 *  buzzer of its own at all. */
function racesForAnAnswerer(kind: OpenQuestion['kind']): boolean {
  return kind !== 'secret' && kind !== 'stake' && kind !== 'forAll';
}

/** What a seated player's own buzzer shows, from the pieces the server already sends. A
 *  false start (pressed before the buzzers opened) and a wrong answer (pressed, answered,
 *  judged) both shut a seat out of the rest of this question, but they are not the same
 *  thing to the seat itself, so they read differently. Winning the race and being judged
 *  correct are not the same moment either — `thinking` covers the gap between them. */
function buzzStateFor(
  race: OpenQuestion['race'],
  lockedOut: number[],
  falseStarts: number[],
  reveal: OpenQuestion['reveal'],
  seat: number,
): BuzzState {
  if (falseStarts.includes(seat)) return 'penalty';
  if (lockedOut.includes(seat)) return 'wrong';
  if (!race) return 'locked';
  if (race.winnerSeat === null) return 'armed';
  if (race.winnerSeat !== seat) return 'lost';
  return reveal ? 'won' : 'thinking';
}

/** The pack's own lettered choices, shown from the moment the question opens — the same
 *  `showContent` step as the prompt (`docs/12-question-engine.md`), just a second list
 *  next to it. Nothing here changes how a question is answered: the buzzer race and the
 *  host's verdict work exactly as they do for a spoken answer, this only supplies the
 *  choices themselves, which the pack carried all along but nothing displayed. The correct
 *  one lights up once the host's reveal names it. */
function AnswerOptions({
  packId,
  options,
  correctLabels,
}: {
  packId: string;
  options: NonNullable<OpenQuestion['options']>;
  correctLabels: string[];
}) {
  return (
    <div className="grid w-full max-w-2xl grid-cols-1 gap-2 desk:grid-cols-2">
      {options.map((option) => (
        <div
          key={option.label}
          className={cn(
            'flex items-center gap-2 rounded-md border px-3 py-2 text-left',
            correctLabels.includes(option.label)
              ? 'border-gold-400 bg-[#FFC53D14]'
              : 'border-line-subtle bg-surface-1',
          )}
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-sm bg-surface-3 font-bold text-sm">
            {option.label}
          </span>
          <span className="min-w-0 flex-1">
            {option.content.map((item, index) => (
              // The pack's own fixed list of content for this one option, not something a
              // player reorders — the identical case as the prompt above.
              // biome-ignore lint/suspicious/noArrayIndexKey: see above.
              <PromptItem key={index} packId={packId} item={item} />
            ))}
          </span>
        </div>
      ))}
    </div>
  );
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
  kind,
  prompt,
  options,
  shownAt,
  race,
  lockedOut,
  falseStarts,
  answerDeadline,
  reveal,
  mySeat,
  answerSeconds,
  onBuzz,
}: {
  packId: string;
  category: string;
  value: number;
  /** `secret` and `stake` both reach this stage already answered — a hand-over
   *  (`SecretHandoff`) or an auction (`StakeAuction`) put someone in the winner's spot
   *  before the table ever saw the question — so nobody here ever had a race to lose, and
   *  the buzzer says nothing to anyone but the seat that was chosen or won the bidding.
   *  `forAll` never has a buzzer at all: everyone already has the floor, judged one seat
   *  at a time from the side panel instead (`RolePanel`). */
  kind: OpenQuestion['kind'];
  prompt: OpenQuestion['prompt'];
  /** The pack's own lettered choices, when it offers them instead of leaving the answer
   *  to be spoken aloud. */
  options: OpenQuestion['options'];
  /** When this question opened — the one moment every viewer's own video or audio can
   *  seek against, so the same clip lands at roughly the same place for everyone. */
  shownAt: number;
  race: OpenQuestion['race'];
  lockedOut: number[];
  falseStarts: number[];
  /** The one clock for the whole question — waiting for a buzz and a winner being judged
   *  share it, rather than each getting its own fresh window. */
  answerDeadline: OpenQuestion['answerDeadline'];
  reveal: OpenQuestion['reveal'];
  /** Null for the host and for watchers — neither ever sees a buzzer of their own. */
  mySeat: number | null;
  /** Only for sizing the ring's own 0–100%; the deadline itself already accounts for it. */
  answerSeconds: number;
  onBuzz: () => void;
}) {
  const countdown = useCountdown(race && !reveal ? answerDeadline : null, answerSeconds * 1000);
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
          <PromptItem key={index} packId={packId} item={item} syncAt={shownAt} />
        ))}
        {options ? (
          <AnswerOptions packId={packId} options={options} correctLabels={reveal?.right ?? []} />
        ) : null}
      </div>
      <RevealedAnswer packId={packId} reveal={reveal} />
      {mySeat !== null && (racesForAnAnswerer(kind) || race?.winnerSeat === mySeat) ? (
        <BuzzButton
          state={buzzStateFor(race, lockedOut, falseStarts, reveal, mySeat)}
          onPress={onBuzz}
        />
      ) : null}
    </div>
  );
}
