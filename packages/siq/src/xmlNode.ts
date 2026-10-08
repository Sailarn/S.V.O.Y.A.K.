import type { X2jOptions } from 'fast-xml-parser';

/** How the game's reader parses `content.xml` into `Node`s: attributes under `@name`, text
 *  under `#text`, nothing coerced (prices and answers stay strings until read), and the
 *  elements that may repeat always as arrays. Shared with the old-format conversion. */
export const PACK_PARSER_OPTIONS = {
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  textNodeName: '#text',
  parseAttributeValue: false,
  parseTagValue: false,
  trimValues: true,
  isArray: (name: string) =>
    ['round', 'theme', 'question', 'item', 'answer', 'param', 'file', 'tag', 'author'].includes(
      name,
    ),
} satisfies X2jOptions;

/** One element of a pack's `content.xml`, as the XML parser hands it over: attributes under
 *  `@name`, text under `#text`, child elements by their tag. */
export type Node = Record<string, unknown>;

export function asNode(value: unknown): Node | undefined {
  return typeof value === 'object' && value !== null ? (value as Node) : undefined;
}

export function asNodes(value: unknown): Node[] {
  if (Array.isArray(value)) return value.filter((entry) => asNode(entry) !== undefined) as Node[];
  const single = asNode(value);
  return single ? [single] : [];
}

export function attribute(node: Node | undefined, name: string): string | undefined {
  const value = node?.[`@${name}`];
  return typeof value === 'string' ? value : undefined;
}

export function text(node: Node | undefined): string {
  if (node === undefined) return '';
  const value = node['#text'];
  return typeof value === 'string' ? value : '';
}

/** A node that is only text parses to a bare string, not an object. */
export function textOf(value: unknown): string {
  if (typeof value === 'string') return value;
  return text(asNode(value));
}
