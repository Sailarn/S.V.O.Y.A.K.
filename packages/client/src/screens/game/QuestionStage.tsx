import type { OpenQuestion } from '@svoyak/protocol';
import { type SyntheticEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import { mediaUrl, packEntryOf } from '@/net/packs';
import { BuzzButton, type BuzzState } from '@/screens/game/BuzzButton';
import { Lightbox } from '@/screens/inspector/Lightbox';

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
  compact,
  magnifiable = true,
}: {
  packId: string;
  item: OpenQuestion['prompt'][number];
  /** When this question opened, for video/audio to catch up to — omitted for the revealed
   *  answer's own media, which has no shared "everyone is watching this live" moment. */
  syncAt?: number;
  /** An `options` question shares the stage with the choices themselves, so its own image
   *  sits small, next to them, rather than filling the space the way one with nothing else
   *  to show does — a tap still opens it full-size (`Lightbox`), so shrinking it costs
   *  nothing. */
  compact?: boolean;
  /** An option's own content sits inside that option's own button already — a second,
   *  nested button to magnify it would be invalid markup, so an image there is plain,
   *  the one place this is ever turned off. */
  magnifiable?: boolean;
}) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const entry = packEntryOf(item);
  const url = entry ? mediaUrl(packId, entry) : item.value;
  const onError = () => setFailed(true);
  const onLoadedMetadata = (event: SyntheticEvent<HTMLMediaElement>) => {
    if (syncAt !== undefined) syncToNow(event.currentTarget, syncAt);
  };

  if (failed) return <FailedMedia />;

  switch (item.kind) {
    case 'image': {
      const sizeClass = cn(
        'max-h-full max-w-full rounded-md object-contain',
        compact && 'max-h-28 max-w-28 desk:max-h-40 desk:max-w-40',
      );
      if (!magnifiable) return <img src={url} alt="" onError={onError} className={sizeClass} />;
      return (
        <>
          <button
            type="button"
            aria-label={t('board.options.magnify')}
            onClick={() => setZoomed(true)}
            className="cursor-zoom-in"
          >
            <img src={url} alt="" onError={onError} className={sizeClass} />
          </button>
          {zoomed ? (
            <Lightbox
              source={url}
              alt={t('board.options.magnify')}
              onClose={() => setZoomed(false)}
            />
          ) : null}
        </>
      );
    }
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
 *  `showContent` step as the prompt (`docs/12-question-engine.md`), just a second list next
 *  to it. Whoever the buzzer race gave the floor to taps one directly (`select_answer`),
 *  judged the instant it arrives against the pack's own right answer — the correct one
 *  lights green, a wrong one red and stays that way for the rest of the question
 *  (`wrongLabels`), so the next seat to try can see what is already ruled out. Everyone
 *  else, and everyone once the question is decided, sees the same grid read-only. */
function AnswerOptions({
  packId,
  options,
  correctLabels,
  wrongLabels,
  interactive,
  onSelect,
}: {
  packId: string;
  options: NonNullable<OpenQuestion['options']>;
  correctLabels: string[];
  wrongLabels: string[];
  /** True only for the seat currently holding the floor, before the question is decided —
   *  a tap from anyone else does nothing on the server either, this just keeps the button
   *  from inviting one. */
  interactive: boolean;
  onSelect: (label: string) => void;
}) {
  return (
    <div className="grid w-full max-w-2xl grid-cols-1 gap-2 desk:max-w-none desk:flex-1 desk:grid-cols-2">
      {options.map((option) => {
        const isCorrect = correctLabels.includes(option.label);
        const isWrong = wrongLabels.includes(option.label);
        return (
          <button
            key={option.label}
            type="button"
            disabled={!interactive || isWrong}
            onClick={() => onSelect(option.label)}
            className={cn(
              'flex cursor-default items-center gap-2 rounded-md border px-3 py-2 text-left transition-colors',
              isCorrect
                ? 'border-green-400 bg-[#35D07E14]'
                : isWrong
                  ? 'border-red-400 bg-[#F2445C14]'
                  : 'border-line-subtle bg-surface-1',
              interactive && !isWrong && 'cursor-pointer hover:border-line-strong',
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
                <PromptItem key={index} packId={packId} item={item} magnifiable={false} />
              ))}
            </span>
          </button>
        );
      })}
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
  wrongLabels,
  reveal,
  mySeat,
  onBuzz,
  onSelectAnswer,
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
  /** `options` labels already tried and found wrong — stays lit for the rest of the
   *  question, even once the buzzers reopen for someone else. */
  wrongLabels: string[];
  reveal: OpenQuestion['reveal'];
  /** Null for the host and for watchers — neither ever sees a buzzer of their own. */
  mySeat: number | null;
  onBuzz: () => void;
  /** The seat currently holding the floor taps one of `options` directly, in place of
   *  answering aloud and waiting on the host's own verdict. */
  onSelectAnswer: (label: string) => void;
}) {
  // Only the seat the race gave the floor to, and only before the question is decided —
  // everyone else sees the same grid, read-only, the same as a tap from them would do
  // nothing on the server either.
  const canSelect = mySeat !== null && race?.winnerSeat === mySeat && !reveal;

  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-3">
      <div className="flex shrink-0 items-center gap-3 border-line-subtle border-b pb-2">
        <span className="flex-1 truncate font-ui font-bold text-fg-secondary text-sm uppercase tracking-wide">
          {category}
        </span>
        <span className="font-mono font-bold text-2xl text-gold-400 tabular-nums">{value}</span>
      </div>
      <div
        className={cn(
          'flex min-h-0 flex-1 gap-4 overflow-y-auto p-2',
          options
            ? 'items-center desk:flex-row phone:flex-col phone:text-center'
            : 'flex-col items-center justify-center text-center',
        )}
      >
        {options ? (
          <>
            {prompt.length > 0 ? (
              <div className="flex shrink-0 flex-col items-center gap-3 desk:max-w-[38%]">
                {prompt.map((item, index) => (
                  // A question's prompt is a fixed list from the pack, not a list a player
                  // can reorder — its own position in that list is a stable key.
                  // biome-ignore lint/suspicious/noArrayIndexKey: see above.
                  <PromptItem key={index} packId={packId} item={item} syncAt={shownAt} compact />
                ))}
              </div>
            ) : null}
            <AnswerOptions
              packId={packId}
              options={options}
              correctLabels={reveal?.right ?? []}
              wrongLabels={wrongLabels}
              interactive={canSelect}
              onSelect={onSelectAnswer}
            />
          </>
        ) : (
          prompt.map((item, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: see above.
            <PromptItem key={index} packId={packId} item={item} syncAt={shownAt} />
          ))
        )}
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
