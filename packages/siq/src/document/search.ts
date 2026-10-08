import { attributeValue, childElement, childElements } from './edit.ts';
import type { ItemPath } from './structure.ts';
import { decodeXml } from './text.ts';
import { rootOf, type XmlDocument, type XmlElement } from './xmlTree.ts';

/** What holds the next level down: an item's own text stops there. */
const CONTAINERS = new Set(['rounds', 'themes', 'questions']);

/** The element's name and every text below it, its children's levels left out: a theme's
 *  own words, not its questions'. Files a question uses are text too, so a search for a
 *  file name finds where it is used. */
function ownText(element: XmlElement): string {
  const parts: string[] = [attributeValue(element, 'name') ?? ''];
  const collect = (node: XmlElement) => {
    for (const child of node.children) {
      if (child.kind === 'text') parts.push(decodeXml(child.raw));
      else if (child.kind === 'cdata') parts.push(child.raw);
      else if (child.kind === 'element' && !CONTAINERS.has(child.name)) collect(child);
    }
  };
  collect(element);
  return parts.join('\n').toLowerCase();
}

function levelBelow(element: XmlElement, container: string, item: string): XmlElement[] {
  const holder = childElement(element, container);
  return holder ? childElements(holder, item) : [];
}

/** Every item whose own text holds `query`, ignoring case, in the tree's order (D-121). */
export function searchPack(document: XmlDocument, query: string): ItemPath[] {
  const wanted = query.trim().toLowerCase();
  if (!wanted) return [];
  const found: ItemPath[] = [];
  const visit = (element: XmlElement, path: ItemPath) => {
    if (ownText(element).includes(wanted)) found.push(path);
    const level = [
      ['rounds', 'round'],
      ['themes', 'theme'],
      ['questions', 'question'],
    ][path.length];
    if (!level) return;
    const [container = '', item = ''] = level;
    for (const [index, child] of levelBelow(element, container, item).entries()) {
      visit(child, [...path, index]);
    }
  };
  visit(rootOf(document), []);
  return found;
}
