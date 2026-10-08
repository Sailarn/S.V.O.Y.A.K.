import { insertChild, removeChild, withChild } from './children.ts';
import { attributeValue, childElement, childElements, textOf, withAttribute } from './edit.ts';
import { encodeText } from './text.ts';
import { parseXml, rootOf, type XmlElement } from './xmlTree.ts';

/** The authors, sources and comments any level of a pack may carry. */
export interface ItemInfo {
  authors: string[];
  sources: string[];
  comments: string;
}

const INFO = 'info';

function elementOf(xml: string): XmlElement {
  return rootOf(parseXml(xml));
}

/** `<container><item>…</item>…</container>`, or nothing for no values. */
function listElement(container: string, item: string, values: readonly string[]): XmlElement {
  const items = values.map((value) => `<${item}>${encodeText(value)}</${item}>`).join('');
  return elementOf(`<${container}>${items}</${container}>`);
}

/** The parent with its child `name` replaced, added at the end, or removed (`null`). */
function withPart(parent: XmlElement, name: string, part: XmlElement | null): XmlElement {
  const existing = childElement(parent, name);
  if (existing && part) return withChild(parent, existing, part);
  if (existing) return removeChild(parent, existing);
  return part ? insertChild(parent, part) : parent;
}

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

/** The element with its info set. What else the info holds (the host's comments, an
 *  extension) stays; parts left empty go, and so does an info left with nothing in it. */
export function withInfo(element: XmlElement, info: ItemInfo): XmlElement {
  const existing = childElement(element, INFO);
  const empty: XmlElement = { kind: 'element', name: INFO, attributes: [], children: [] };
  const comments = info.comments.trim();
  const written = withPart(
    withList(
      withList(existing ?? empty, 'authors', 'author', info.authors),
      'sources',
      'source',
      info.sources,
    ),
    'comments',
    comments ? elementOf(`<comments>${encodeText(info.comments)}</comments>`) : null,
  );
  const saysNothing = !written.children.some((child) => child.kind === 'element');

  if (existing)
    return saysNothing ? removeChild(element, existing) : withChild(element, existing, written);
  if (saysNothing) return element;
  // SIGame's schema orders a question's parts, info first; every other level takes any order.
  const first = element.children.find((child): child is XmlElement => child.kind === 'element');
  return element.name === 'question' && first
    ? insertChild(element, written, first)
    : insertChild(element, written);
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
