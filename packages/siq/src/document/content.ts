import { durationSeconds } from '../parse.ts';
import { elementOf, insertChild, removeChild, withChild } from './children.ts';
import { attributeValue, childElements, textOf, withAttribute } from './edit.ts';
import { withOptionalAttribute } from './info.ts';
import { paramOf, withParam } from './params.ts';
import { optionLabels } from './question.ts';
import { encodeAttribute, encodeText } from './text.ts';
import type { XmlElement, XmlNode } from './xmlTree.ts';

/** Which content of a question: `['question']`, `['answer']`, or an option's,
 *  `['answerOptions', 'B']`. */
export type ContentPlace = readonly string[];

export type ItemKind = 'text' | 'image' | 'audio' | 'video' | 'html';
export type MediaItemKind = Exclude<ItemKind, 'text'>;
export type ItemPlacement = 'screen' | 'background' | 'replic';

/** One content item as plain values, the way the game reads it. */
export interface ContentItemView {
  kind: ItemKind;
  /** The text, a file's name in the pack, or a link. */
  value: string;
  inPack: boolean;
  placement: ItemPlacement;
  seconds: number | null;
  waitForFinish: boolean;
}

const ITEM_KINDS: readonly ItemKind[] = ['text', 'image', 'audio', 'video', 'html'];
const PLACEMENTS: readonly ItemPlacement[] = ['screen', 'background', 'replic'];

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[], fallback: T): T {
  return allowed.find((each) => each === value) ?? fallback;
}

/** The content param at `place`, if the question has it. */
function contentParam(question: XmlElement, place: ContentPlace): XmlElement | undefined {
  const [first, nested] = place;
  const top = first === undefined ? undefined : paramOf(question, first);
  if (nested === undefined || !top) return top;
  return childElements(top, 'param').find((param) => attributeValue(param, 'name') === nested);
}

/** The question with the content param at `place` changed — made, for the question's or the
 *  answer's own content, when it isn't there yet. */
function withContentParam(
  question: XmlElement,
  place: ContentPlace,
  change: (param: XmlElement) => XmlElement,
): XmlElement {
  const [first, nested] = place;
  if (first === undefined) return question;
  const top = paramOf(question, first);
  if (nested === undefined) {
    const param = top ?? elementOf(`<param name="${encodeAttribute(first)}" type="content" />`);
    return withParam(question, first, change(param));
  }
  const option = top && contentParam(question, place);
  if (!top || !option) return question;
  return withParam(question, first, withChild(top, option, change(option)));
}

/** Every content place a question has: its own, its answer's, its options'. */
export function contentPlaces(question: XmlElement): ContentPlace[] {
  return [
    ['question'],
    ['answer'],
    ...optionLabels(question).map((label) => ['answerOptions', label]),
  ];
}

export function contentItemsAt(question: XmlElement, place: ContentPlace): XmlElement[] {
  const param = contentParam(question, place);
  return param ? childElements(param, 'item') : [];
}

export function itemView(item: XmlElement): ContentItemView {
  const seconds = durationSeconds(attributeValue(item, 'duration'));
  return {
    kind: oneOf(attributeValue(item, 'type'), ITEM_KINDS, 'text'),
    value: textOf(item),
    inPack: attributeValue(item, 'isRef')?.toLowerCase() === 'true',
    placement: oneOf(attributeValue(item, 'placement'), PLACEMENTS, 'screen'),
    seconds: Number.isFinite(seconds) ? seconds : null,
    waitForFinish: attributeValue(item, 'waitForFinish')?.toLowerCase() !== 'false',
  };
}

export function insertContentItem(
  question: XmlElement,
  place: ContentPlace,
  index: number,
  item: XmlElement,
): XmlElement {
  return withContentParam(question, place, (param) =>
    insertChild(param, item, childElements(param, 'item')[index]),
  );
}

export function updateContentItem(
  question: XmlElement,
  place: ContentPlace,
  index: number,
  change: (item: XmlElement) => XmlElement,
): XmlElement {
  const item = contentItemsAt(question, place)[index];
  if (!item) return question;
  return withContentParam(question, place, (param) => withChild(param, item, change(item)));
}

export function removeContentItem(
  question: XmlElement,
  place: ContentPlace,
  index: number,
): XmlElement {
  const item = contentItemsAt(question, place)[index];
  if (!item) return question;
  return withContentParam(question, place, (param) => removeChild(param, item));
}

/** The item swapped with its neighbour before (-1) or after (+1) it. */
export function moveContentItem(
  question: XmlElement,
  place: ContentPlace,
  index: number,
  offset: -1 | 1,
): XmlElement {
  const items = contentItemsAt(question, place);
  const item = items[index];
  const neighbour = items[index + offset];
  if (!item || !neighbour) return question;
  return withContentParam(question, place, (param) => ({
    ...param,
    children: param.children.map((child) => {
      if (child === item) return neighbour;
      if (child === neighbour) return item;
      return child;
    }),
  }));
}

export function newTextItem(text: string): XmlElement {
  return elementOf(text ? `<item>${encodeText(text)}</item>` : '<item />');
}

/** A picture, sound, video or HTML file in the pack, by its name (unescaped). */
export function newMediaItem(kind: MediaItemKind, fileName: string): XmlElement {
  return elementOf(`<item type="${kind}" isRef="True">${encodeText(fileName)}</item>`);
}

/** The item's text, or for a file its name. */
export function withItemText(item: XmlElement, text: string): XmlElement {
  const children: XmlNode[] = text ? [{ kind: 'text', raw: encodeText(text) }] : [];
  return { ...item, children };
}

/** Where it plays: on screen (SIGame's default, written as nothing), behind the rest, or
 *  as the host's line. */
export function withItemPlacement(item: XmlElement, placement: ItemPlacement): XmlElement {
  return withOptionalAttribute(item, 'placement', placement === 'screen' ? '' : placement);
}

/** A whole or fractional number of seconds as .NET writes a time span: `00:00:05`,
 *  `01:02:05`, `00:00:02.5`. */
export function timeSpan(seconds: number): string {
  const whole = Math.floor(seconds);
  const fraction = Number((seconds - whole).toFixed(3));
  const twoDigits = (value: number) => String(value).padStart(2, '0');
  const clock = [Math.floor(whole / 3600), Math.floor((whole % 3600) / 60), whole % 60]
    .map(twoDigits)
    .join(':');
  return fraction > 0 ? `${clock}${String(fraction).slice(1)}` : clock;
}

/** How long it stays, or as long as it takes (`null`). */
export function withItemSeconds(item: XmlElement, seconds: number | null): XmlElement {
  return withOptionalAttribute(
    item,
    'duration',
    seconds !== null && seconds > 0 ? timeSpan(seconds) : '',
  );
}

/** Whether the next item waits for this one to end: SIGame's default yes is written as
 *  nothing. */
export function withItemWait(item: XmlElement, wait: boolean): XmlElement {
  return wait
    ? withOptionalAttribute(item, 'waitForFinish', '')
    : withAttribute(item, 'waitForFinish', 'False');
}
