import type { OpenQuestion } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { mediaUrl } from '@/net/packs';
import { BuzzButton, type BuzzState } from '@/screens/game/BuzzButton';

function PromptItem({ packId, item }: { packId: string; item: OpenQuestion['prompt'][number] }) {
  const url = item.source === 'pack' ? mediaUrl(packId, item.value) : item.value;

  switch (item.kind) {
    case 'image':
      return <img src={url} alt="" className="max-h-full max-w-full rounded-md object-contain" />;
    // The `.siq` format carries no caption track for either kind — there is nothing to
    // point a <track> at yet.
    case 'audio':
      // biome-ignore lint/a11y/useMediaCaption: see above.
      return <audio controls src={url} className="w-full max-w-sm" />;
    case 'video':
      // biome-ignore lint/a11y/useMediaCaption: see above.
      return <video controls src={url} className="max-h-full max-w-full rounded-md" />;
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

/** What a seated player's own buzzer shows, from the pieces the server already sends: a
 *  false start shuts a seat out for the whole question, win/lose only exist once the race
 *  has a verdict, and everything before that is either waiting or live. */
function buzzStateFor(race: OpenQuestion['race'], lockedOut: number[], seat: number): BuzzState {
  if (lockedOut.includes(seat)) return 'penalty';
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

/** The host's own accept/reject, shown only while a race has a winner nobody has judged
 *  yet. The buttons print what they will actually do to the score, including the penalty
 *  rule's own answer to "wrong costs how much" — never a promise the room's rules would
 *  break (SIGame's own `JudgePad`). */
function JudgePad({
  price,
  penalty,
  onJudge,
}: {
  price: number;
  penalty: boolean;
  onJudge: (correct: boolean) => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex shrink-0 gap-2">
      <button
        type="button"
        onClick={() => onJudge(true)}
        className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1 rounded-md bg-(--cyan-400) font-ui font-bold text-ink-1000 hover:brightness-110"
      >
        {t('board.judge.accept', { value: `+${price}` })}
      </button>
      <button
        type="button"
        onClick={() => onJudge(false)}
        className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1 rounded-md bg-red-500 font-ui font-bold text-[#FFE3E7] hover:brightness-110"
      >
        {t('board.judge.reject', { value: penalty ? `−${price}` : '0' })}
      </button>
    </div>
  );
}

/** The question, drawn where the board was: a cell just opened, so the table sees what it
 *  hides instead of the board underneath it. `showContent` (the prompt), `chooseAnswerer
 *  (race)` (the buzzers) and the host's verdict all run here; the picker's turn and the
 *  board's return are the next engine step (`docs/12-question-engine.md`). */
export function QuestionStage({
  packId,
  category,
  value,
  prompt,
  race,
  lockedOut,
  reveal,
  isHost,
  mySeat,
  penalty,
  onArmBuzzers,
  onBuzz,
  onJudge,
  onContinue,
}: {
  packId: string;
  category: string;
  value: number;
  prompt: OpenQuestion['prompt'];
  race: OpenQuestion['race'];
  lockedOut: number[];
  reveal: OpenQuestion['reveal'];
  isHost: boolean;
  /** Null for the host and for watchers — neither ever sees a buzzer of their own. */
  mySeat: number | null;
  /** Whether a wrong answer actually costs the room anything, for the judge pad's own
   *  labels — never a promise the room's rules would break. */
  penalty: boolean;
  onArmBuzzers: () => void;
  onBuzz: () => void;
  onJudge: (correct: boolean) => void;
  onContinue: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-3">
      <div className="flex shrink-0 items-center gap-3 border-line-subtle border-b pb-2">
        <span className="flex-1 truncate font-ui font-bold text-fg-secondary text-sm uppercase tracking-wide">
          {category}
        </span>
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
      {/* Nothing advances by itself (D-30): the host's own controls are the only way the
          buzzers open or a verdict lands. */}
      {isHost && !reveal && !race ? (
        <button
          type="button"
          onClick={onArmBuzzers}
          className="flex min-h-11 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md border border-line bg-surface-2 font-ui font-semibold text-fg hover:border-line-strong hover:bg-surface-3"
        >
          {t('board.armBuzzers')}
        </button>
      ) : null}
      {isHost && !reveal && race?.winnerSeat != null ? (
        <JudgePad price={value} penalty={penalty} onJudge={onJudge} />
      ) : null}
      {isHost && reveal ? (
        <button
          type="button"
          onClick={onContinue}
          className="flex min-h-11 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md bg-gold-400 font-ui font-semibold text-ink-1000 hover:bg-gold-300"
        >
          {t('board.continue')}
        </button>
      ) : null}
      {mySeat !== null ? (
        <BuzzButton state={buzzStateFor(race, lockedOut, mySeat)} onPress={onBuzz} />
      ) : null}
    </div>
  );
}
