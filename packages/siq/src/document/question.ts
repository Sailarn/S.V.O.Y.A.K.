import {
  elementOf,
  emptyElement,
  insertChild,
  removeChild,
  withChild,
  withPart,
} from './children.ts';
import { attributeValue, childElement, childElements, textOf } from './edit.ts';
import { hostCommentOf, withOptionalAttribute } from './info.ts';
import { encodeAttribute, encodeText } from './text.ts';
import type { XmlElement } from './xmlTree.ts';

/** Every question type SIGame plays (D-120). `simple` is written as no type at all. */
export const QUESTION_TYPES = [
  'simple',
  'secret',
  'secretPublicPrice',
  'secretNoQuestion',
  'stake',
  'stakeAll',
  'noRisk',
  'forAll',
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

/** How a question is answered: in words, by a lettered option, or by a spot on a picture.
 *  SIGame's `number` is not offered: the game can't play it (D-120). */
export const ANSWER_TYPES = ['text', 'select', 'point'] as const;
export type AnswerType = (typeof ANSWER_TYPES)[number];

export type SelectionMode = 'any' | 'exceptCurrent';

/** A range of prices to pick from: a cat's, or a stake's. */
export interface NumberSet {
  minimum: number;
  maximum: number;
  step: number;
}

/** What a question's settings say, as plain values. */
export interface QuestionSettings {
  /** As written; '' for a simple question. */
  type: string;
  selectionMode: SelectionMode | null;
  theme: string;
  price: NumberSet | null;
  /** As written; '' for an answer in words. */
  answerType: string;
  deviation: number | null;
  answerSeconds: number | null;
  right: string[];
  wrong: string[];
  hostComment: string;
}

const SECRET_TYPES: readonly string[] = ['secret', 'secretPublicPrice', 'secretNoQuestion'];
/** The types whose price is picked from a range. */
const RANGED_TYPES: readonly string[] = [...SECRET_TYPES, 'stake', 'stakeAll'];

export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 8;
const LETTERS = 'ABCDEFGH';
/** SIGame never judges a spot tighter than this (`AnswerChecker`). */
export const MIN_DEVIATION = 0.02;
export const DEFAULT_DEVIATION = 0.05;

function paramOf(question: XmlElement, name: string): XmlElement | undefined {
  const params = childElement(question, 'params');
  return (
    params && childElements(params, 'param').find((param) => attributeValue(param, 'name') === name)
  );
}

function paramText(question: XmlElement, name: string): string | undefined {
  const param = paramOf(question, name);
  return param && textOf(param);
}

function numberOrNull(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function textParam(name: string, value: string): XmlElement {
  return elementOf(`<param name="${encodeAttribute(name)}">${encodeText(value)}</param>`);
}

/** The question with a param set, added, or removed (`null`). Params go before the
 *  answers, as SIGame's schema orders a question. */
function withParam(question: XmlElement, name: string, param: XmlElement | null): XmlElement {
  const params = childElement(question, 'params');
  const existing = params && paramOf(question, name);
  if (params && existing) {
    return withChild(
      question,
      params,
      param ? withChild(params, existing, param) : removeChild(params, existing),
    );
  }
  if (!param) return question;
  if (params) return withChild(question, params, insertChild(params, param));
  const answers = childElement(question, 'right') ?? childElement(question, 'wrong');
  return insertChild(question, insertChild(emptyElement('params'), param), answers);
}

function numberSetOf(param: XmlElement | undefined): NumberSet | null {
  const set = param && childElement(param, 'numberSet');
  if (!set) return null;
  const read = (name: string) => numberOrNull(attributeValue(set, name)) ?? 0;
  return { minimum: read('minimum'), maximum: read('maximum'), step: read('step') };
}

function answersOf(question: XmlElement, list: 'right' | 'wrong'): string[] {
  const holder = childElement(question, list);
  return holder ? childElements(holder, 'answer').map(textOf) : [];
}

export function questionSettings(question: XmlElement): QuestionSettings {
  const selectionMode = paramText(question, 'selectionMode');
  return {
    type: attributeValue(question, 'type') ?? '',
    selectionMode:
      selectionMode === 'any' || selectionMode === 'exceptCurrent' ? selectionMode : null,
    theme: paramText(question, 'theme') ?? '',
    price: numberSetOf(paramOf(question, 'price')),
    answerType: paramText(question, 'answerType') ?? '',
    deviation: numberOrNull(paramText(question, 'answerDeviation')),
    answerSeconds: numberOrNull(paramText(question, 'answerDuration')),
    right: answersOf(question, 'right'),
    wrong: answersOf(question, 'wrong'),
    hostComment: hostCommentOf(question),
  };
}

/** The question as another type. Settings the new type doesn't use go (undo brings them
 *  back); a cat gets SIGame's default, kept from its picker (D-120). */
export function withQuestionType(question: XmlElement, type: QuestionType): XmlElement {
  let changed = withOptionalAttribute(question, 'type', type === 'simple' ? '' : type);
  if (!SECRET_TYPES.includes(type)) changed = withParam(changed, 'selectionMode', null);
  if (!SECRET_TYPES.includes(type) || type === 'secretNoQuestion') {
    changed = withParam(changed, 'theme', null);
  }
  if (!RANGED_TYPES.includes(type)) changed = withParam(changed, 'price', null);
  if (SECRET_TYPES.includes(type) && !paramOf(changed, 'selectionMode')) {
    changed = withParam(changed, 'selectionMode', textParam('selectionMode', 'exceptCurrent'));
  }
  return changed;
}

export function withSelectionMode(question: XmlElement, mode: SelectionMode): XmlElement {
  return withParam(question, 'selectionMode', textParam('selectionMode', mode));
}

/** A cat's theme, as the players see it; empty for the question's own. */
export function withSecretTheme(question: XmlElement, theme: string): XmlElement {
  return withParam(question, 'theme', theme.trim() ? textParam('theme', theme.trim()) : null);
}

export function withPriceRange(question: XmlElement, range: NumberSet | null): XmlElement {
  return withParam(
    question,
    'price',
    range
      ? elementOf(
          `<param name="price" type="numberSet"><numberSet minimum="${range.minimum}" maximum="${range.maximum}" step="${range.step}" /></param>`,
        )
      : null,
  );
}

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
 *  start as A–D, a spot in the middle with SIGame's usual tolerance, and the right answer
 *  becomes one they can be (D-120). */
export function withAnswerType(question: XmlElement, type: AnswerType): XmlElement {
  const settings = questionSettings(question);
  const firstRight = settings.right[0];
  let changed = withParam(
    question,
    'answerType',
    type === 'text' ? null : textParam('answerType', type),
  );
  if (type !== 'select') changed = withParam(changed, 'answerOptions', null);
  if (type !== 'point') changed = withParam(changed, 'answerDeviation', null);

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
  return changed;
}

/** Fractions of the picture, to four places: enough for any screen. */
function fraction(value: number): string {
  return String(Number(Math.min(1, Math.max(0, value)).toFixed(4)));
}

/** A point question's right spot (fractions of the picture's width and height) and its
 *  tolerance, never tighter than SIGame judges. */
export function withPointAnswer(
  question: XmlElement,
  x: number,
  y: number,
  deviation: number,
): XmlElement {
  const tolerance = String(Number(Math.max(MIN_DEVIATION, deviation).toFixed(4)));
  return withParam(
    withAnswers(question, [`${fraction(x)},${fraction(y)}`], questionSettings(question).wrong),
    'answerDeviation',
    textParam('answerDeviation', tolerance),
  );
}

/** Seconds to answer, or the game's own default (`null`). */
export function withAnswerSeconds(question: XmlElement, seconds: number | null): XmlElement {
  return withParam(
    question,
    'answerDuration',
    seconds !== null && seconds > 0 ? textParam('answerDuration', String(seconds)) : null,
  );
}
