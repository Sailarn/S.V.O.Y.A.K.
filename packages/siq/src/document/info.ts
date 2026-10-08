import {
  elementOf,
  emptyElement,
  insertChild,
  removeChild,
  withChild,
  withPart,
} from './children.ts';
import { attributeValue, childElement, childElements, textOf, withAttribute } from './edit.ts';
import { encodeText } from './text.ts';
import type { XmlElement } from './xmlTree.ts';

/** The authors, sources and comments any level of a pack may carry. */
export interface ItemInfo {
  authors: string[];
  sources: string[];
  comments: string;
}

const INFO = 'info';

function listValues(parent: XmlElement, container: string, item: string): string[] {
  const holder = childElement(parent, container);
  return holder ? childElements(holder, item).map(textOf) : [];
}

function withList(
  parent: XmlElement,
  container: string,
  item: string,
  values: readonly string[],
): XmlElement {
  const kept = values.map((value) => value.trim()).filter((value) => value !== '');
  return withPart(parent, container, kept.length ? listElement(container, item, kept) : null);
}

export function infoOf(element: XmlElement): ItemInfo {
  const info = childElement(element, INFO);
  if (!info) return { authors: [], sources: [], comments: '' };
  const comments = childElement(info, 'comments');
  return {
    authors: listValues(info, 'authors', 'author'),
    sources: listValues(info, 'sources', 'source'),
    comments: comments ? textOf(comments) : '',
  };
}

/** `<container><item>…</item>…</container>`. */
function listElement(container: string, item: string, values: readonly string[]): XmlElement {
  const items = values.map((value) => `<${item}>${encodeText(value)}</${item}>`).join('');
  return elementOf(`<${container}>${items}</${container}>`);
}

/** A text child of the info, or none for empty text. */
function textPart(name: string, text: string): XmlElement | null {
  return text.trim() ? elementOf(`<${name}>${encodeText(text)}</${name}>`) : null;
}

/** The element with its info changed. An info left with nothing in it goes; a new one
 *  goes first in a question, which SIGame's schema orders, and last anywhere else. */
function changeInfo(element: XmlElement, change: (info: XmlElement) => XmlElement): XmlElement {
  const existing = childElement(element, INFO);
  const written = change(existing ?? emptyElement(INFO));
  const saysNothing = !written.children.some((child) => child.kind === 'element');

  if (existing) {
    return saysNothing ? removeChild(element, existing) : withChild(element, existing, written);
  }
  if (saysNothing) return element;
  const first = element.children.find((child): child is XmlElement => child.kind === 'element');
  return element.name === 'question' && first
    ? insertChild(element, written, first)
    : insertChild(element, written);
}

/** The element with its info set. What else the info holds (the host's comments, an
 *  extension) stays; parts left empty go. */
export function withInfo(element: XmlElement, info: ItemInfo): XmlElement {
  return changeInfo(element, (current) =>
    withPart(
      withList(
        withList(current, 'authors', 'author', info.authors),
        'sources',
        'source',
        info.sources,
      ),
      'comments',
      textPart('comments', info.comments),
    ),
  );
}

/** What only the host sees of a question. */
export function hostCommentOf(question: XmlElement): string {
  const info = childElement(question, INFO);
  const comment = info && childElement(info, 'showmanComments');
  return comment ? textOf(comment) : '';
}

export function withHostComment(question: XmlElement, comment: string): XmlElement {
  return changeInfo(question, (info) =>
    withPart(info, 'showmanComments', textPart('showmanComments', comment)),
  );
}

export function tagsOf(pack: XmlElement): string[] {
  return listValues(pack, 'tags', 'tag');
}

export function withTags(pack: XmlElement, tags: readonly string[]): XmlElement {
  return withList(pack, 'tags', 'tag', tags);
}

/** The element with an attribute set, or without it for an empty value: a cleared date is
 *  no date, not an empty one. */
export function withOptionalAttribute(
  element: XmlElement,
  name: string,
  value: string,
): XmlElement {
  const trimmed = value.trim();
  if (trimmed !== '') return withAttribute(element, name, trimmed);
  if (attributeValue(element, name) === undefined) return element;
  return {
    ...element,
    attributes: element.attributes.filter((attribute) => attribute.name !== name),
  };
}
