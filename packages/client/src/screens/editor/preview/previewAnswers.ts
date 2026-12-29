import {
  isPointRight,
  type OpenQuestion,
  type PointSpot,
  parseNumber,
  parseRightPoint,
  spotAsAnswer,
} from '@svoyak/protocol';
import type { Question } from '@svoyak/siq';

/** What the preview's players answer: the pack's own right answer, or a wrong one - the pack's
 *  own again when it names any. */

/** The corners and the middle: one of them is off any right spot, unless the whole picture
 *  counts as right. */
const SPOTS: readonly PointSpot[] = [
  { x: 0.15, y: 0.15 },
  { x: 0.85, y: 0.85 },
  { x: 0.85, y: 0.15 },
  { x: 0.15, y: 0.85 },
  { x: 0.5, y: 0.5 },
];

/** The pack's own words; undefined when it has none of that kind. */
export function textAnswer(question: Question, correct: boolean): string | undefined {
  return (correct ? question.right[0] : question.wrong[0]) || undefined;
}

/** The choice to tap, one nobody has tapped yet; undefined when none of that kind is left. */
export function optionAnswer(
  open: OpenQuestion,
  question: Question,
  correct: boolean,
): string | undefined {
  return question.options?.find(
    ({ label }) => question.right.includes(label) === correct && !open.wrongLabels.includes(label),
  )?.label;
}

export function numberAnswer(open: OpenQuestion, question: Question, correct: boolean): number {
  const right = parseNumber(question.right[0]) ?? 0;
  if (correct) return right;
  const deviation = open.number?.deviation ?? 0;
  return right + deviation + Math.max(1, Math.round(Math.abs(right) / 10));
}

export function spotAnswer(open: OpenQuestion, question: Question, correct: boolean): PointSpot {
  const right = parseRightPoint(question.right[0]);
  if (!right) return { x: 0.5, y: 0.5 };
  if (correct) return { x: right.x, y: right.y };
  const tolerance = open.point?.tolerance ?? 0;
  return SPOTS.find((spot) => !isPointRight(spot, right, tolerance)) ?? { x: 0.5, y: 0.5 };
}

/** A player's answer as an everyone-answers question takes it, always as text; undefined when
 *  the pack has none of that kind. */
export function writtenAnswer(
  open: OpenQuestion,
  question: Question,
  correct: boolean,
): string | undefined {
  if (open.point) return spotAsAnswer(spotAnswer(open, question, correct));
  if (open.number) return String(numberAnswer(open, question, correct));
  return optionAnswer(open, question, correct) ?? textAnswer(question, correct);
}
