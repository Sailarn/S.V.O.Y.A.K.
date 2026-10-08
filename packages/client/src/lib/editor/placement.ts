import { type ItemPath, itemCount, type XmlDocument } from '@svoyak/siq/document';

/** Where a pasted or dropped piece lands (D-121): after the selected item of its own level,
 *  or at the end of the selected parent. A round needs nothing selected; a theme needs a
 *  round, a question a theme. `depth` is the piece's level: 1 round, 2 theme, 3 question. */
export function pasteTarget(
  document: XmlDocument,
  depth: number,
  selected: ItemPath | null,
): { parent: ItemPath; index: number } | null {
  const ownLevel = selected?.[depth - 1];
  if (selected && ownLevel !== undefined) {
    return { parent: selected.slice(0, depth - 1), index: ownLevel + 1 };
  }
  if (selected && selected.length === depth - 1) {
    return { parent: selected, index: itemCount(document, selected) };
  }
  if (depth === 1) return { parent: [], index: itemCount(document, []) };
  return null;
}
