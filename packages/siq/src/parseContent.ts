import { type AnswerOption, CONTENT_KINDS, type ContentItem, PLACEMENTS } from './model.ts';
import { durationSeconds, oneOf } from './parseValues.ts';
import { asNode, asNodes, attribute, type Node, text } from './xmlNode.ts';

// What a question shows, read from its params: content items, lettered options, and the
// pack's logo.

/** Options are lettered params sitting beside the question's own params. */
const OPTION_LABEL = /^[A-Z]$/;

export function contentItems(param: Node | undefined): ContentItem[] {
  if (!param) return [];
  // A param holding only text is a text item; so is each <item> with no attributes,
  // which is how most questions are written and how the parser hands them over.
  const raw = Array.isArray(param.item) ? param.item : param.item === undefined ? [] : [param.item];
  if (raw.length === 0) {
    const plain = text(param);
    return plain === '' ? [] : [textItem(plain)];
  }

  return raw.map((entry) => {
    if (typeof entry === 'string') return textItem(entry);
    const item = asNode(entry) ?? {};
    const kind = oneOf(attribute(item, 'type'), CONTENT_KINDS, 'text');
    const seconds = durationSeconds(attribute(item, 'duration'));
    const inPack = attribute(item, 'isRef')?.toLowerCase() === 'true';
    return {
      kind,
      value: text(item),
      // Media that isn't in the pack is a link to somebody else's server.
      source: kind === 'text' ? 'inline' : inPack ? 'pack' : 'url',
      placement: oneOf(attribute(item, 'placement'), PLACEMENTS, 'screen'),
      waitForFinish: attribute(item, 'waitForFinish')?.toLowerCase() !== 'false',
      ...(Number.isFinite(seconds) ? { seconds } : {}),
    };
  });
}

export function textItem(value: string): ContentItem {
  return { kind: 'text', value, source: 'inline', placement: 'screen', waitForFinish: true };
}

export function paramsByName(question: Node): Map<string, Node> {
  const params = new Map<string, Node>();
  for (const param of asNodes(asNode(question.params)?.param)) {
    const name = attribute(param, 'name');
    if (name !== undefined) params.set(name, param);
  }
  return params;
}

export function answerOptions(params: Map<string, Node>): AnswerOption[] | undefined {
  const group = params.get('answerOptions');
  if (!group) return undefined;

  // The letters are params of the group itself in some packs, siblings in others.
  const lettered = asNodes(group.param).filter((param) =>
    OPTION_LABEL.test(attribute(param, 'name') ?? ''),
  );
  const source =
    lettered.length > 0
      ? lettered
      : [...params].filter(([name]) => OPTION_LABEL.test(name)).map(([, param]) => param);

  const options = source.map((param) => ({
    label: attribute(param, 'name') ?? '',
    content: contentItems(param),
  }));
  return options.length > 0 ? options : undefined;
}

/** The pack's logo: `@name` is one of its own images, anything else a link elsewhere. */
export function logoOf(value: string | undefined): ContentItem | undefined {
  if (!value) return undefined;
  const inPack = value.startsWith('@');
  return {
    kind: 'image',
    value: inPack ? value.slice(1) : value,
    source: inPack ? 'pack' : 'url',
    placement: 'screen',
    waitForFinish: true,
  };
}
