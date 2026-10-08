import { childElement, childElements, withRoot } from './edit.ts';
import { rootOf, type XmlDocument, type XmlElement, type XmlNode } from './xmlTree.ts';

/** A round, a theme or a question, by its indexes: `[round]`, `[round, theme]`,
 *  `[round, theme, question]`. `[]` is the pack itself. */
export type ItemPath = readonly number[];

/** What holds the items at each depth below the pack. */
const LEVELS = [
  { container: 'rounds', item: 'round' },
  { container: 'themes', item: 'theme' },
  { container: 'questions', item: 'question' },
] as const;

const WHITESPACE = /^\s*$/;

function itemsUnder(parent: XmlElement, depth: number): XmlElement[] {
  const level = LEVELS[depth];
  const container = level && childElement(parent, level.container);
  return level && container ? childElements(container, level.item) : [];
}

function withChild(parent: XmlElement, old: XmlNode, next: XmlNode): XmlElement {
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
function insertChild(parent: XmlElement, element: XmlElement, before?: XmlElement): XmlElement {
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
function removeChild(parent: XmlElement, element: XmlElement): XmlElement {
  const position = parent.children.indexOf(element);
  const from = indentBefore(parent.children, position) ? position - 1 : position;
  return {
    ...parent,
    children: [...parent.children.slice(0, from), ...parent.children.slice(position + 1)],
  };
}

/** The parent with its container changed, made first if it has none. */
function withContainer(
  parent: XmlElement,
  name: string,
  change: (container: XmlElement) => XmlElement,
): XmlElement {
  const existing = childElement(parent, name);
  if (existing) return withChild(parent, existing, change(existing));
  return insertChild(parent, change({ kind: 'element', name, attributes: [], children: [] }));
}

function changeAt(
  element: XmlElement,
  path: ItemPath,
  depth: number,
  change: (item: XmlElement) => XmlElement,
): XmlElement {
  const [index, ...rest] = path;
  if (index === undefined) return change(element);
  const level = LEVELS[depth];
  const container = level && childElement(element, level.container);
  const target = level && container ? childElements(container, level.item)[index] : undefined;
  if (!container || !target) return element;
  const changed = changeAt(target, rest, depth + 1, change);
  if (changed === target) return element;
  return withChild(element, container, withChild(container, target, changed));
}

/** The item at `path`, or undefined when there is none. */
export function itemAt(document: XmlDocument, path: ItemPath): XmlElement | undefined {
  let current: XmlElement | undefined = rootOf(document);
  for (const [depth, index] of path.entries()) {
    current = current && itemsUnder(current, depth)[index];
  }
  return current;
}

/** How many items sit directly under `parentPath`. */
export function itemCount(document: XmlDocument, parentPath: ItemPath): number {
  const parent = itemAt(document, parentPath);
  return parent ? itemsUnder(parent, parentPath.length).length : 0;
}

/** The document with the item at `path` changed. The same document when the path leads
 *  nowhere or nothing changed, so undo records nothing (D-113). */
export function updateItem(
  document: XmlDocument,
  path: ItemPath,
  change: (item: XmlElement) => XmlElement,
): XmlDocument {
  const root = rootOf(document);
  const changed = changeAt(root, path, 0, change);
  return changed === root ? document : withRoot(document, changed);
}

/** `item` placed under `parentPath` at `index` (at the end when past it). */
export function insertItem(
  document: XmlDocument,
  parentPath: ItemPath,
  index: number,
  item: XmlElement,
): XmlDocument {
  const level = LEVELS[parentPath.length];
  if (!level) return document;
  return updateItem(document, parentPath, (parent) =>
    withContainer(parent, level.container, (container) =>
      insertChild(container, item, childElements(container, level.item)[index]),
    ),
  );
}

/** Applies `change` to the container holding the item at `path`, given the item. */
function changeContainerOf(
  document: XmlDocument,
  path: ItemPath,
  change: (container: XmlElement, items: XmlElement[], index: number) => XmlElement,
): XmlDocument {
  const index = path.at(-1);
  const level = LEVELS[path.length - 1];
  if (index === undefined || !level) return document;
  return updateItem(document, path.slice(0, -1), (parent) => {
    const container = childElement(parent, level.container);
    if (!container) return parent;
    const changed = change(container, childElements(container, level.item), index);
    return changed === container ? parent : withChild(parent, container, changed);
  });
}

export function removeItem(document: XmlDocument, path: ItemPath): XmlDocument {
  return changeContainerOf(document, path, (container, items, index) => {
    const target = items[index];
    return target ? removeChild(container, target) : container;
  });
}

/** The item swapped with its neighbour before (-1) or after (+1) it. */
export function moveItem(document: XmlDocument, path: ItemPath, offset: -1 | 1): XmlDocument {
  return changeContainerOf(document, path, (container, items, index) => {
    const target = items[index];
    const neighbour = items[index + offset];
    if (!target || !neighbour) return container;
    return {
      ...container,
      children: container.children.map((child) => {
        if (child === target) return neighbour;
        if (child === neighbour) return target;
        return child;
      }),
    };
  });
}

/** A copy of the item right after it. A deep copy: the tree finds elements by identity, so
 *  two places may never hold the same one. */
export function cloneItem(document: XmlDocument, path: ItemPath): XmlDocument {
  const item = itemAt(document, path);
  const index = path.at(-1);
  if (!item || index === undefined || path.length === 0) return document;
  return insertItem(document, path.slice(0, -1), index + 1, structuredClone(item));
}
