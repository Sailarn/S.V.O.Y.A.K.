import { elementOf, insertChild, removeChild, withChild, withPart } from './children.ts';
import { attributeValue, childElement, childElements } from './edit.ts';
import { paramOf, textParam, withParam } from './params.ts';
import { type AnswerType, questionSettings } from './question.ts';
import { encodeText } from './text.ts';
import type { XmlElement } from './xmlTree.ts';

export const MIN_OPTIONS = 2;

export const MAX_OPTIONS = 8;

const LETTERS = 'ABCDEFGH';

/** SIGame never judges a spot tighter than this (`AnswerChecker`). */
export const MIN_DEVIATION = 0.02;

export const DEFAULT_DEVIATION = 0.05;

function answerXml(answer: string): string {
  return answer === '' ? '<answer />' : `<answer>${encodeText(answer)}</answer>`;
}

/** Right and wrong answers. With no right answer, one empty one stays, as SIQuester keeps
 *  it; with no wrong answers, the list goes. */
export function withAnswers(
  question: XmlElement,
  right: readonly string[],
  wrong: readonly string[],
): XmlElement {
  const clean = (answers: readonly string[]) =>
    answers.map((answer) => answer.trim()).filter((answer) => answer !== '');
  const rightAnswers = clean(right);
  const wrongAnswers = clean(wrong);
  const rightElement = elementOf(
    `<right>${(rightAnswers.length ? rightAnswers : ['']).map(answerXml).join('')}</right>`,
  );
  const existingRight = childElement(question, 'right');
  const withRight = existingRight
    ? withChild(question, existingRight, rightElement)
    : insertChild(question, rightElement, childElement(question, 'wrong'));
  return withPart(
    withRight,
    'wrong',
    wrongAnswers.length
      ? elementOf(`<wrong>${wrongAnswers.map(answerXml).join('')}</wrong>`)
      : null,
  );
}

export function optionLabels(question: XmlElement): string[] {
  const group = paramOf(question, 'answerOptions');
  return group
    ? childElements(group, 'param').map((param) => attributeValue(param, 'name') ?? '')
    : [];
}

function optionParam(label: string): XmlElement {
  return elementOf(`<param name="${label}" type="content"><item /></param>`);
}

/** The question with `count` lettered options (2 to 8): letters added empty, or the last
 *  ones taken away. */
export function withOptionCount(question: XmlElement, count: number): XmlElement {
  const group =
    paramOf(question, 'answerOptions') ?? elementOf('<param name="answerOptions" type="group" />');
  const wanted = Math.min(MAX_OPTIONS, Math.max(MIN_OPTIONS, count));
  const options = childElements(group, 'param');
  let changed = group;
  for (const option of options.slice(wanted)) changed = removeChild(changed, option);
  for (const letter of LETTERS.slice(options.length, wanted)) {
    changed = insertChild(changed, optionParam(letter));
  }
  return withParam(question, 'answerOptions', changed);
}

function isSpot(answer: string | undefined): boolean {
  return /^\s*[\d.]+\s*,\s*[\d.]+/.test(answer ?? '');
}

/** How the question is answered. Moving away from options or a spot drops them; options
 *  start as A–D, a spot in the middle with SIGame's usual tolerance, a number as 0 with no
 *  room either way, and the right answer becomes one they can be (D-120). */
export function withAnswerType(question: XmlElement, type: AnswerType): XmlElement {
  const settings = questionSettings(question);
  const firstRight = settings.right[0];
  let changed = withParam(
    question,
    'answerType',
    type === 'text' ? null : textParam('answerType', type),
  );
  if (type !== 'select') changed = withParam(changed, 'answerOptions', null);
  if (type !== 'point' && type !== 'number') {
    changed = withParam(changed, 'answerDeviation', null);
  }

  if (type === 'select') {
    if (!paramOf(changed, 'answerOptions')) changed = withOptionCount(changed, 4);
    if (!optionLabels(changed).includes(firstRight ?? '')) {
      changed = withAnswers(changed, ['A'], settings.wrong);
    }
  }
  if (type === 'point') {
    if (!isSpot(firstRight)) changed = withAnswers(changed, ['0.5,0.5'], settings.wrong);
    if (!paramOf(changed, 'answerDeviation')) {
      changed = withParam(
        changed,
        'answerDeviation',
        textParam('answerDeviation', String(DEFAULT_DEVIATION)),
      );
    }
  }
  if (type === 'number' && !isNumber(firstRight)) {
    changed = withAnswers(changed, ['0'], settings.wrong);
  }
  return changed;
}

function isNumber(answer: string | undefined): boolean {
  return /^\s*-?\d+([.,]\d+)?\s*$/.test(answer ?? '');
}

/** A number question's right number and how far off still counts — never below none. */
export function withNumberAnswer(
  question: XmlElement,
  right: number,
  deviation: number,
): XmlElement {
  const room = String(Number(Math.max(0, deviation).toFixed(4)));
  return withParam(
    withAnswers(question, [String(right)], questionSettings(question).wrong),
    'answerDeviation',
    room === '0' ? null : textParam('answerDeviation', room),
  );
}

/** Fractions of the picture, to four places: enough for any screen. */
function fraction(value: number): string {
  return String(Number(Math.min(1, Math.max(0, value)).toFixed(4)));
}

/** The picture's width to its height, when a point question's answer names it as its third
 *  number; nothing for any other answer, words with commas among them too. */
const NAMED_RATIO = /^\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*$/;

/** A point question's right spot (fractions of the picture's width and height) and its
 *  tolerance, never tighter than SIGame judges. The picture's ratio stays when the pack names
 *  it: the tolerance is measured by it. */
export function withPointAnswer(
  question: XmlElement,
  x: number,
  y: number,
  deviation: number,
): XmlElement {
  const tolerance = String(Number(Math.max(MIN_DEVIATION, deviation).toFixed(4)));
  const { right, wrong } = questionSettings(question);
  const ratio = NAMED_RATIO.exec(right[0] ?? '')?.[1];
  const spot = [fraction(x), fraction(y), ...(ratio === undefined ? [] : [ratio])].join(',');
  return withParam(
    withAnswers(question, [spot], wrong),
    'answerDeviation',
    textParam('answerDeviation', tolerance),
  );
}
