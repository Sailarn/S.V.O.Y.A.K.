import {
  contentItemsAt,
  contentPlaces,
  itemView,
  updateContentItem,
  withItemText,
} from './content.ts';
import { attributeValue, withAttribute } from './edit.ts';
import { type ItemInfo, infoOf, withInfo } from './info.ts';
import { questionSettings, withAnswers } from './question.ts';
import { type ItemPath, itemAt, itemCount, updateItem } from './structure.ts';
import type { XmlDocument, XmlElement } from './xmlTree.ts';

const WHITESPACE = /\s/;
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

/** SIQuester's typography fix (`StringExtensions.Wikify`), ported as it is (D-121): a
 *  hyphen between spaces becomes a dash, three dots an ellipsis, straight quotes «», and the
 *  text is trimmed. */
export function wikify(text: string): string {
  let fixed = '';
  for (let index = 0; index < text.length; index++) {
    const character = text[index] ?? '';
    const before = text[index - 1] ?? '';
    const after = text[index + 1] ?? '';
    if (
      character === '-' &&
      index > 0 &&
      WHITESPACE.test(before) &&
      index < text.length - 1 &&
      WHITESPACE.test(after)
    ) {
      fixed += '—';
    } else if (character === '.' && text.slice(index, index + 3) === '...') {
      fixed += '…';
      index += 2;
    } else if (character === '"') {
      if (index === 0 || WHITESPACE.test(before) || LETTER_OR_DIGIT.test(after)) fixed += '«';
      else if (
        index === text.length - 1 ||
        !LETTER_OR_DIGIT.test(after) ||
        LETTER_OR_DIGIT.test(before)
      ) {
        fixed += '»';
      } else fixed += character;
    } else {
      fixed += character;
    }
  }
  return fixed.trim();
}

function isWebAddress(text: string): boolean {
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(text)) return false;
  try {
    return new URL(text).href.length > 0;
  } catch {
    return false;
  }
}

/** The first letter or digit made capital, as SIQuester does for authors and sources; a web
 *  address is left as it is. */
export function growFirstLetter(text: string): string {
  if (isWebAddress(text)) return text;
  const first = [...text].findIndex((character) => LETTER_OR_DIGIT.test(character));
  if (first === -1) return text;
  const characters = [...text];
  characters[first] = characters[first]?.toUpperCase() ?? '';
  return characters.join('');
}

/** Trailing dots and spaces taken off, as SIQuester does for comments. */
export function clearPoints(text: string): string {
  return text.replace(/(?<=.)[.\s]+$/u, '');
}

function sameInfo(first: ItemInfo, second: ItemInfo): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

function withFixedInfo(element: XmlElement): XmlElement {
  const info = infoOf(element);
  const fixed: ItemInfo = {
    authors: info.authors.map((author) => growFirstLetter(wikify(author))),
    sources: info.sources.map((source) => growFirstLetter(wikify(source))),
    comments: clearPoints(wikify(info.comments)),
  };
  return sameInfo(info, fixed) ? element : withInfo(element, fixed);
}

function withFixedQuestion(question: XmlElement): XmlElement {
  let fixed = question;
  for (const place of contentPlaces(question)) {
    for (const [index, item] of contentItemsAt(question, place).entries()) {
      const view = itemView(item);
      const text = wikify(view.value);
      if (view.kind === 'text' && text !== view.value) {
        fixed = updateContentItem(fixed, place, index, (each) => withItemText(each, text));
      }
    }
  }
  const { right, wrong } = questionSettings(fixed);
  const fixedRight = right.map(wikify);
  const fixedWrong = wrong.map(wikify);
  if (fixedRight.join('\n') !== right.join('\n') || fixedWrong.join('\n') !== wrong.join('\n')) {
    fixed = withAnswers(fixed, fixedRight, fixedWrong);
  }
  return withFixedInfo(fixed);
}

function withFixedTheme(theme: XmlElement): XmlElement {
  const name = attributeValue(theme, 'name') ?? '';
  const fixedName = wikify(name);
  return withFixedInfo(fixedName === name ? theme : withAttribute(theme, 'name', fixedName));
}

/** The whole pack's typography fixed, where SIQuester fixes it: theme names, question
 *  texts, answers, and every level's authors, sources and comments. The same document when
 *  there is nothing to fix, so undo records nothing. */
export function withTypography(document: XmlDocument): XmlDocument {
  let fixed = updateItem(document, [], withFixedInfo);
  const visit = (path: ItemPath) => {
    const depth = path.length;
    if (depth === 1) fixed = updateItem(fixed, path, withFixedInfo);
    if (depth === 2) fixed = updateItem(fixed, path, withFixedTheme);
    if (depth === 3) fixed = updateItem(fixed, path, withFixedQuestion);
    if (depth < 3 && itemAt(fixed, path)) {
      for (let index = 0; index < itemCount(fixed, path); index++) visit([...path, index]);
    }
  };
  for (let index = 0; index < itemCount(fixed, []); index++) visit([index]);
  return fixed;
}
