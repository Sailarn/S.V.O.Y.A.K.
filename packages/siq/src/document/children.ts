import { childElement } from './edit.ts';
import { parseXml, rootOf, type XmlElement, type XmlNode } from './xmlTree.ts';

/** Changing an element's children while keeping the file readable: a new child takes its
 *  siblings' indentation, a removed one takes its line's (D-119). */

const WHITESPACE = /^\s*$/;

export function withChild(parent: XmlElement, old: XmlNode, next: XmlNode): XmlElement {
  return { ...parent, children: parent.children.map((child) => (child === old ? next : child)) };
}

/** The whitespace just before a child, when the child sits on its own line. */
function indentBefore(children: readonly XmlNode[], position: number): XmlNode | null {
  const previous = children[position - 1];
  return previous?.kind === 'text' && WHITESPACE.test(previous.raw)
    ? { kind: 'text', raw: previous.raw }
    : null;
}

/** `element` placed before `before`, or after the last element child, on a line of its own
 *  indented like its siblings. */
export function insertChild(
  parent: XmlElement,
  element: XmlElement,
  before?: XmlElement,
): XmlElement {
  const { children } = parent;
  if (before) {
    const position = children.indexOf(before);
    const indent = indentBefore(children, position);
    return {
      ...parent,
      children: [
        ...children.slice(0, position),
        element,
        ...(indent ? [indent] : []),
        ...children.slice(position),
      ],
    };
  }
  const last = children.findLastIndex((child) => child.kind === 'element');
  if (last === -1) return { ...parent, children: [...children, element] };
  const indent = indentBefore(children, last);
  return {
    ...parent,
    children: [
      ...children.slice(0, last + 1),
      ...(indent ? [indent] : []),
      element,
      ...children.slice(last + 1),
    ],
  };
}

/** `element` taken out, with the indentation of its line. */
export function removeChild(parent: XmlElement, element: XmlElement): XmlElement {
  const position = parent.children.indexOf(element);
  const from = indentBefore(parent.children, position) ? position - 1 : position;
  return {
    ...parent,
    children: [...parent.children.slice(0, from), ...parent.children.slice(position + 1)],
  };
}

/** An element written as XML: the simplest way to make one well-formed. */
export function elementOf(xml: string): XmlElement {
  return rootOf(parseXml(xml));
}

export function emptyElement(name: string): XmlElement {
  return { kind: 'element', name, attributes: [], children: [] };
}

/** The parent with its child `name` replaced, added at the end, or removed (`null`). */
export function withPart(parent: XmlElement, name: string, part: XmlElement | null): XmlElement {
  const existing = childElement(parent, name);
  if (existing && part) return withChild(parent, existing, part);
  if (existing) return removeChild(parent, existing);
  return part ? insertChild(parent, part) : parent;
}
