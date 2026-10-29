import { XMLBuilder, XMLParser } from 'fast-xml-parser';
import type { Pack } from './model.ts';
import { everyQuestion } from './summary.ts';

const PARSER_OPTIONS = {
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  textNodeName: '#text',
  parseAttributeValue: false,
  parseTagValue: false,
  trimValues: false,
  suppressBooleanAttributes: false,
} as const;

/** A downloaded link: where its file now lives inside the pack. */
export interface FetchedMedia {
  url: string;
  /** File name only — the folder comes from the item's type, as everywhere else. */
  fileName: string;
}

type Node = Record<string, unknown>;

function isNode(value: unknown): value is Node {
  return typeof value === 'object' && value !== null;
}

/** Walks every `<item>` in the document, whatever nests it. */
function forEachItem(node: unknown, visit: (item: Node) => void): void {
  if (Array.isArray(node)) {
    for (const entry of node) forEachItem(entry, visit);
    return;
  }
  if (!isNode(node)) return;

  for (const [key, value] of Object.entries(node)) {
    if (key === 'item') {
      for (const item of Array.isArray(value) ? value : [value]) {
        if (isNode(item)) visit(item);
      }
    }
    forEachItem(value, visit);
  }
}

/** Points a pack's internet links at files now carried inside it, leaving every other
 *  byte of the document alone. The result is still a `.siq` that SIGame itself can read
 *  (D-46). */
export function rewriteUrlsToFiles(xml: string, fetched: readonly FetchedMedia[]): string {
  if (fetched.length === 0) return xml;

  const byUrl = new Map(fetched.map((item) => [item.url, item.fileName]));
  const document: unknown = new XMLParser(PARSER_OPTIONS).parse(xml);

  forEachItem(document, (item) => {
    const isRef = String(item['@isRef'] ?? '').toLowerCase() === 'true';
    const value = item['#text'];
    if (isRef || typeof value !== 'string') return;

    const fileName = byUrl.get(value.trim());
    if (fileName === undefined) return;

    item['#text'] = fileName;
    item['@isRef'] = 'True';
  });

  return new XMLBuilder({ ...PARSER_OPTIONS, format: false }).build(document);
}

/** A pack's skeleton, ignoring media bytes, file names and dates: what stays the same
 *  when the author re-exports the pack after fixing a typo elsewhere (D-47). The caller
 *  hashes it — this package holds no crypto so it runs anywhere. */
export function fingerprintSource(pack: Pack): string {
  const lines: string[] = [pack.name.trim()];

  for (const round of pack.rounds) {
    lines.push(`round:${round.kind}:${round.name.trim()}`);
    for (const theme of round.themes) {
      lines.push(`theme:${theme.name.trim()}:${theme.questions.length}`);
    }
  }

  for (const question of everyQuestion(pack)) {
    const answers = question.right.map((answer) => answer.trim().toLowerCase()).join('|');
    lines.push(`q:${question.kind}:${question.price}:${answers}`);
  }

  return lines.join('\n');
}
