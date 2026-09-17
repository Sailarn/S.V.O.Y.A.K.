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

/** The question, drawn where the board was: a cell just opened, so the table sees what it
 *  hides instead of the board underneath it. `showContent` (the prompt) and `chooseAnswerer
 *  (race)` (the buzzers) both run here; judging and the answer are later engine steps
 *  (`docs/12-question-engine.md`) and arrive with the fields that use them. */
export function QuestionStage({
  packId,
  category,
  value,
  prompt,
  race,
  lockedOut,
  isHost,
  mySeat,
  onArmBuzzers,
  onBuzz,
}: {
  packId: string;
  category: string;
  value: number;
  prompt: OpenQuestion['prompt'];
  race: OpenQuestion['race'];
  lockedOut: number[];
  isHost: boolean;
  /** Null for the host and for watchers — neither ever sees a buzzer of their own. */
  mySeat: number | null;
  onArmBuzzers: () => void;
  onBuzz: () => void;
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
      {/* Nothing advances by itself (D-30): the host's own button is the only way the
          buzzers ever open. */}
      {isHost && !race ? (
        <button
          type="button"
          onClick={onArmBuzzers}
          className="flex min-h-11 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md border border-line bg-surface-2 font-ui font-semibold text-fg hover:border-line-strong hover:bg-surface-3"
        >
          {t('board.armBuzzers')}
        </button>
      ) : null}
      {mySeat !== null ? (
        <BuzzButton state={buzzStateFor(race, lockedOut, mySeat)} onPress={onBuzz} />
      ) : null}
    </div>
  );
}
