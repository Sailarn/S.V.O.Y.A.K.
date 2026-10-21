import { elementOf } from './children.ts';
import { attributeValue, childElement, childElements, textOf } from './edit.ts';
import { hostCommentOf, withOptionalAttribute } from './info.ts';
import { paramOf, paramText, textParam, withParam } from './params.ts';
import type { XmlElement } from './xmlTree.ts';

// A question's answers and lettered options, edited on their own.
export * from './answers.ts';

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

/** The cats: a question given away, not answered by its picker. */
export const SECRET_TYPES: readonly string[] = ['secret', 'secretPublicPrice', 'secretNoQuestion'];
/** The types whose price is picked from a range. */
export const RANGED_TYPES: readonly string[] = [...SECRET_TYPES, 'stake', 'stakeAll'];

function numberOrNull(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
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

/** Seconds to answer, or the game's own default (`null`). */
export function withAnswerSeconds(question: XmlElement, seconds: number | null): XmlElement {
  return withParam(
    question,
    'answerDuration',
    seconds !== null && seconds > 0 ? textParam('answerDuration', String(seconds)) : null,
  );
}
