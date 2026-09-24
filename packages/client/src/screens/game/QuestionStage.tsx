import type { OpenQuestion } from '@svoyak/protocol';
import { cn } from '@/lib/cn';
import { AnswerInput } from '@/screens/game/AnswerInput';
import { AnswerOptions } from '@/screens/game/AnswerOptions';
import { racesForAnAnswerer } from '@/screens/game/buzzState';
import { MyBuzzer } from '@/screens/game/MyBuzzer';
import { PromptList } from '@/screens/game/PromptList';
import { RevealedAnswer } from '@/screens/game/RevealedAnswer';

/** Whether this seat has a place to type on this question (D-72): every seat taking part
 *  in an everyone-answers question once writing has opened, or the seat holding the floor
 *  alone — never for a lettered-options question, answered by a tap instead. The field stays
 *  shown, locked, once the clock runs out, so the answer sent is still there to read. */
function writesHere(open: OpenQuestion, seat: number): boolean {
  if (open.reveal) return false;
  if (open.allAnswer) {
    return (
      open.answerDeadline !== null &&
      (open.allAnswer.pending.includes(seat) || seat in open.answers)
    );
  }
  return !open.options && open.race?.winnerSeat === seat && open.secretPrice?.chosen !== null;
}

/** The question, drawn where the board was: a cell just opened, so the table sees what it
 *  hides instead of the board underneath it. Read-only for everyone here — the host's own
 *  controls that move it forward (arm the buzzers, judge, move on) live in the side panel,
 *  in the same spot "Start the game" sits before play begins. */
export function QuestionStage({
  packId,
  category,
  value,
  open,
  paused,
  falseStart,
  mySeat,
  onBuzz,
  onSelectAnswer,
  onSubmitAnswer,
  onMediaEnded,
}: {
  packId: string;
  category: string;
  value: number;
  /** The question as the server sent it. `secret` and `stake` reach this stage already
   *  answered — a hand-over or an auction put someone in the winner's spot before the table
   *  saw the question — so the buzzer says nothing to anyone but that seat; `forAll` and
   *  `stakeAll` never have one at all, judged one seat at a time from the side panel. */
  open: OpenQuestion;
  /** The host has paused the game: this seat's buzzer and choices wait for them. */
  paused: boolean;
  /** The room's false-start rule (D-69): whether early presses count, and the lock's length. */
  falseStart: { on: boolean; ms: number };
  /** Null for the host and for watchers — neither ever sees a buzzer of their own. */
  mySeat: number | null;
  onBuzz: () => void;
  /** The seat currently holding the floor taps one of `options` directly, in place of
   *  answering aloud and waiting on the host's own verdict. */
  onSelectAnswer: (label: string) => void;
  /** This seat's own typed answer (D-72). */
  onSubmitAnswer: (text: string) => void;
  /** Every clip the step on screen waits for has played to its end — only the host's
   *  screen listens, and moves on to the next step or opens the buzzers (D-68, D-80). */
  onMediaEnded?: () => void;
}) {
  const { kind, prompt, options, race, wrongLabels, reveal } = open;
  const syncAt = open.stepStartedAt ?? open.shownAt;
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
                <PromptList
                  packId={packId}
                  prompt={prompt}
                  step={open.step}
                  syncAt={syncAt}
                  compact
                  {...(onMediaEnded ? { onAllMediaEnded: onMediaEnded } : {})}
                />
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
          <PromptList
            packId={packId}
            prompt={prompt}
            step={open.step}
            syncAt={syncAt}
            {...(onMediaEnded ? { onAllMediaEnded: onMediaEnded } : {})}
          />
        )}
      </div>
      <RevealedAnswer packId={packId} reveal={reveal} />
      {mySeat !== null && writesHere(open, mySeat) ? (
        <AnswerInput open={open} seat={mySeat} onSubmit={onSubmitAnswer} />
      ) : null}
      {mySeat !== null && (racesForAnAnswerer(kind) || race?.winnerSeat === mySeat) ? (
        <MyBuzzer
          open={open}
          seat={mySeat}
          paused={paused}
          falseStart={falseStart}
          onBuzz={onBuzz}
        />
      ) : null}
    </div>
  );
}
