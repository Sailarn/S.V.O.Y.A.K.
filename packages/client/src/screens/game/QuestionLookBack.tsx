import type { OpenQuestion } from '@svoyak/protocol';
import { Carousel } from '@/components/core/Carousel';
import { AnswerOptions } from '@/screens/game/AnswerOptions';
import { PromptItem } from '@/screens/game/PromptItem';
import { lookBackSlides, numberedSteps } from '@/screens/game/promptStep';
import { StepContent } from '@/screens/game/StepContent';

type Looked = Pick<OpenQuestion, 'prompt' | 'options' | 'wrongLabels'>;

/** A decided question brought back to look at (D-83, D-98): every step of its content, one
 *  slide each — the host's line, the clip, the question after it — and its choices with the
 *  right one lit, where it has them. Its clips are this device's own to play. */
export function QuestionLookBack({
  packId,
  question,
  right,
}: {
  packId: string;
  question: Looked;
  right: string[];
}) {
  const steps = numberedSteps(question.prompt);
  const { options } = question;
  return (
    <Carousel count={lookBackSlides(question)}>
      {(slide) =>
        slide < steps.length ? (
          <StepContent
            entries={steps[slide] ?? []}
            render={({ item, index }) => (
              <PromptItem key={index} packId={packId} item={item} imageLayout="fill" />
            )}
          />
        ) : options ? (
          <AnswerOptions
            packId={packId}
            options={options}
            correctLabels={right}
            wrongLabels={question.wrongLabels}
            interactive={false}
            onSelect={() => undefined}
          />
        ) : null
      }
    </Carousel>
  );
}
