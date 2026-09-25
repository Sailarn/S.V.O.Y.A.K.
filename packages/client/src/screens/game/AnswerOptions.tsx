import type { OpenQuestion } from '@svoyak/protocol';
import { cn } from '@/lib/cn';
import { PromptItem } from '@/screens/game/PromptItem';

/** The pack's own lettered choices, shown from the moment the question opens — the same
 *  `showContent` step as the prompt (`docs/12-question-engine.md`), just a second list next
 *  to it. Whoever the buzzer race gave the floor to taps one directly (`select_answer`),
 *  judged the instant it arrives against the pack's own right answer — the correct one
 *  lights green, a wrong one red and stays that way for the rest of the question
 *  (`wrongLabels`), so the next seat to try can see what is already ruled out. Everyone
 *  else, and everyone once the question is decided, sees the same grid read-only. */
export function AnswerOptions({
  packId,
  options,
  correctLabels,
  wrongLabels,
  interactive,
  shown = options.length,
  onSelect,
}: {
  packId: string;
  options: NonNullable<OpenQuestion['options']>;
  /** How many have appeared so far (D-93): the rest keep their places, unseen, so nothing
   *  moves as each one comes in. */
  shown?: number;
  correctLabels: string[];
  wrongLabels: string[];
  /** True only for the seat currently holding the floor, before the question is decided —
   *  a tap from anyone else does nothing on the server either, this just keeps the button
   *  from inviting one. */
  interactive: boolean;
  onSelect: (label: string) => void;
}) {
  return (
    <div className="grid w-full max-w-2xl shrink-0 grid-cols-1 gap-2 desk:max-w-none desk:grid-cols-2">
      {options.map((option, index) => {
        const isCorrect = correctLabels.includes(option.label);
        const isWrong = wrongLabels.includes(option.label);
        return (
          // The option is a box: its choose button fills it from behind, and its content sits
          // on top, letting taps through — except a picture, which is its own tap target and
          // opens full size (a button inside a button is invalid), for whoever taps it.
          <div
            key={option.label}
            className={cn(
              'relative flex items-center gap-2 rounded-md border px-3 py-2 text-left transition-colors',
              isCorrect
                ? 'border-green-400 bg-[#35D07E14]'
                : isWrong
                  ? 'border-red-400 bg-[#F2445C14]'
                  : 'border-line-subtle bg-surface-1',
              interactive && !isWrong && 'hover:border-line-strong',
              index >= shown && 'invisible',
            )}
          >
            <button
              type="button"
              aria-label={option.label}
              disabled={!interactive || isWrong}
              onClick={() => onSelect(option.label)}
              className={cn(
                'absolute inset-0 cursor-default rounded-md',
                interactive && !isWrong && 'cursor-pointer',
              )}
            />
            <span className="pointer-events-none relative flex size-7 shrink-0 items-center justify-center rounded-sm bg-surface-3 font-bold text-sm">
              {option.label}
            </span>
            <span className="pointer-events-none relative min-w-0 flex-1">
              {option.content.map((item, index) => (
                // The pack's own fixed list of content for this one option, not something a
                // player reorders — the same as the question's own prompt.
                // biome-ignore lint/suspicious/noArrayIndexKey: see above.
                <span key={index} className={item.kind === 'image' ? 'pointer-events-auto' : ''}>
                  <PromptItem packId={packId} item={item} />
                </span>
              ))}
            </span>
          </div>
        );
      })}
    </div>
  );
}
