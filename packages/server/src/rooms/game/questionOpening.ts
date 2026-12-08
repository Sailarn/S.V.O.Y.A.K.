import {
  type HostAnswer,
  type OpenQuestion,
  parseRightPoint,
  pointTolerance,
} from '@svoyak/protocol';
import type { ContentItem, Question } from '@svoyak/siq';

// What a question brings with it as it opens: the answer the host reads, and a
// picture-point question's spot.

function wordsOf(content: ContentItem[]): string {
  return content
    .filter((item) => item.kind === 'text')
    .map((item) => item.value.trim())
    .join(' ');
}

/** The answer as the host reads it while the question is on (D-97): to accept, the short
 *  right answers — for lettered choices, each right letter with its own words — then the
 *  detailed answer's words, each said once; not to accept, the pack's wrong answers.
 *  Pictures, clips and sounds are left out; a picture-point question's spot comes as one. */
export function hostAnswerOf(question: Question): HostAnswer {
  // A picture-point question's right answer is a spot, not words to read out (D-106): it
  // goes along as the spot itself.
  const said = question.point ? [] : question.right;
  const right = said.map((answer) => {
    const option = question.options?.find((choice) => choice.label === answer);
    const words = option ? wordsOf(option.content) : '';
    return words ? `${answer} — ${words}` : answer;
  });
  const detailed = question.answerContent
    .filter((item) => item.kind === 'text')
    .map((item) => item.value.trim());
  const spot = question.point ? parseRightPoint(question.right[0]) : null;
  return {
    right: [...new Set([...right, ...detailed].filter((line) => line !== ''))],
    wrong: [...new Set(question.wrong.map((answer) => answer.trim()))].filter(
      (answer) => answer !== '',
    ),
    ...(spot ? { spot } : {}),
  };
}

/** A picture-point question as it opens (D-106): its tolerance, its picture's ratio, no taps
 *  yet — or, when its pack broke it (no picture, a right answer that is no spot), flagged to
 *  play as a plain one, the host told. Nothing for any other question. */
export function pointOf(question: Question): Pick<OpenQuestion, 'point' | 'pointBroken'> {
  if (!question.point) return {};
  const right = parseRightPoint(question.right[0]);
  const hasPicture = question.prompt.some((item) => item.kind === 'image');
  if (!right || !hasPicture) return { pointBroken: true };
  return {
    point: { tolerance: pointTolerance(question.point.deviation), ratio: right.ratio, taps: [] },
  };
}
