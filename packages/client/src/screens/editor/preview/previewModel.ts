import {
  parseRightPoint,
  pointTolerance,
  type RevealedAnswer,
  type RightPoint,
} from '@svoyak/protocol';
import { contentSteps, type Question } from '@svoyak/siq';

/** One screen of the preview (D-115): a step of the question's content, the time to answer,
 *  or the answer. */
export type PreviewPhase =
  | { kind: 'question'; step: number }
  | { kind: 'timer' }
  | { kind: 'answer' };

/** The players' screens a question goes through, in order. */
export function previewPhases(question: Question): PreviewPhase[] {
  const steps = Math.max(1, contentSteps(question.prompt).length);
  return [
    ...Array.from({ length: steps }, (_, step) => ({ kind: 'question' as const, step })),
    { kind: 'timer' },
    { kind: 'answer' },
  ];
}

/** What the answer screen shows: the answer as the game reveals it, and for a point
 *  question the right spot's ring at its tolerance. */
export function previewReveal(question: Question): {
  reveal: RevealedAnswer;
  ring: (RightPoint & { tolerance: number }) | null;
} {
  const right = question.point ? parseRightPoint(question.right[0]) : null;
  return {
    reveal: {
      right: question.right,
      content: question.answerContent,
      ...(question.comment ? { comment: question.comment } : {}),
      ...(right ? { point: { x: right.x, y: right.y } } : {}),
    },
    ring:
      right && question.point
        ? { ...right, tolerance: pointTolerance(question.point.deviation) }
        : null,
  };
}
