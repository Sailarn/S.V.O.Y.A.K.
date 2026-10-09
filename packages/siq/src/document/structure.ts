import { insertChild, removeChild, withChild } from './children.ts';
import { childElement, childElements, withRoot } from './edit.ts';
import { rootOf, type XmlDocument, type XmlElement } from './xmlTree.ts';

/** A round, a theme or a question, by its indexes: `[round]`, `[round, theme]`,
 *  `[round, theme, question]`. `[]` is the pack itself. */
export type ItemPath = readonly number[];

/** What holds the items at each depth below the pack. */
const LEVELS = [
  { container: 'rounds', item: 'round' },
  { container: 'themes', item: 'theme' },
  { container: 'questions', item: 'question' },
] as const;

function itemsUnder(parent: XmlElement, depth: number): XmlElement[] {
  const level = LEVELS[depth];
  const container = level && childElement(parent, level.container);
  return level && container ? childElements(container, level.item) : [];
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

/** Where an item moved from `from` to `index` under `parent` (counted before it left)
 *  ends up: leaving shifts the later siblings in its own list back by one. */
export function landingIndex(from: ItemPath, parent: ItemPath, index: number): number {
  const fromIndex = from.at(-1) ?? -1;
  const sameParent =
    parent.length === from.length - 1 && parent.every((each, at) => each === from[at]);
  return sameParent && fromIndex < index ? index - 1 : index;
}

/** The item at `from` moved under `parent`, to `index` as counted before it left: a drag
 *  inside the pack, one edit (D-125). The same document when it would land where it is. */
export function relocateItem(
  document: XmlDocument,
  from: ItemPath,
  parent: ItemPath,
  index: number,
): XmlDocument {
  const item = itemAt(document, from);
  if (!item || from.length === 0 || parent.length !== from.length - 1) return document;
  const landing = landingIndex(from, parent, index);
  const stays = parent.every((each, at) => each === from[at]) && landing === from.at(-1);
  if (stays) return document;
  return insertItem(removeItem(document, from), parent, landing, item);
}
