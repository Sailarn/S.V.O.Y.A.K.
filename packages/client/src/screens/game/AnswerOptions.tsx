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
                // player reorders — the same as the question's own prompt.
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
