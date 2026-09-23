import type { OpenQuestion } from '@svoyak/protocol';
import { cn } from '@/lib/cn';
import { AnswerOptions } from '@/screens/game/AnswerOptions';
import { BuzzButton } from '@/screens/game/BuzzButton';
import { buzzStateFor, racesForAnAnswerer } from '@/screens/game/buzzState';
import { PromptItem } from '@/screens/game/PromptItem';
import { RevealedAnswer } from '@/screens/game/RevealedAnswer';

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
  paused,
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
  /** The host has paused the game: this seat's buzzer and choices wait for them. */
  paused: boolean;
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
  const canSelect = mySeat !== null && race?.winnerSeat === mySeat && !reveal && !paused;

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
          state={buzzStateFor({ race, lockedOut, falseStarts, reveal, paused }, mySeat)}
          onPress={onBuzz}
        />
      ) : null}
    </div>
  );
}
