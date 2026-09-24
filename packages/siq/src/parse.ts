import { XMLParser } from 'fast-xml-parser';
import {
  type AnswerOption,
  type ContentItem,
  type ContentKind,
  type ManifestFile,
  type Pack,
  type Placement,
  type PriceRange,
  type Question,
  type QuestionKind,
  type Round,
  SECRET_KINDS,
  type Theme,
} from './model.ts';

/** `.siq` version 5 — what every pack written by a current SIGame produces. */
export const SUPPORTED_FORMAT = 5;

export class PackParseError extends Error {}

const QUESTION_KINDS: readonly QuestionKind[] = [
  'simple',
  'secret',
  'secretPublicPrice',
  'secretNoQuestion',
  'stake',
  'stakeAll',
  'noRisk',
  'forAll',
];
/** The format's other names for types it already has. */
const KIND_ALIASES: Readonly<Record<string, QuestionKind>> = {
  forYourself: 'noRisk',
  withButton: 'simple',
};
const CONTENT_KINDS: readonly ContentKind[] = ['text', 'image', 'audio', 'video', 'html'];
const PLACEMENTS: readonly Placement[] = ['screen', 'background', 'replic'];
/** Options are lettered params sitting beside the question's own params. */
const OPTION_LABEL = /^[A-Z]$/;

type Node = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  // Text nodes carry the content we care about, so they get a predictable name, and
  // nothing is coerced: prices and answers stay strings until we read them.
  textNodeName: '#text',
  parseAttributeValue: false,
  parseTagValue: false,
  trimValues: true,
  isArray: (name) =>
    ['round', 'theme', 'question', 'item', 'answer', 'param', 'file', 'tag', 'author'].includes(
      name,
    ),
});

function asNode(value: unknown): Node | undefined {
  return typeof value === 'object' && value !== null ? (value as Node) : undefined;
}

function asNodes(value: unknown): Node[] {
  if (Array.isArray(value)) return value.filter((entry) => asNode(entry) !== undefined) as Node[];
  const single = asNode(value);
  return single ? [single] : [];
}

function attribute(node: Node | undefined, name: string): string | undefined {
  const value = node?.[`@${name}`];
  return typeof value === 'string' ? value : undefined;
}

function text(node: Node | undefined): string {
  if (node === undefined) return '';
  const value = node['#text'];
  return typeof value === 'string' ? value : '';
}

/** A node that is only text parses to a bare string, not an object. */
function textOf(value: unknown): string {
  if (typeof value === 'string') return value;
  return text(asNode(value));
}

function textList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(textOf);
  return value === undefined ? [] : [textOf(value)];
}

function number(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** A content item's `duration`, in seconds: SIGame writes a .NET time span — `00:00:02`,
 *  `00:00:02.5000000`, `1.00:00:00` with days — and a bare number is taken as seconds.
 *  NaN when it is neither. */
export function durationSeconds(value: string | undefined): number {
  if (value === undefined) return Number.NaN;
  const span = /^(?:(\d+)\.)?(\d+):(\d+):(\d+(?:\.\d+)?)$/.exec(value.trim());
  if (!span) return number(value, Number.NaN);
  const [, days = '0', hours = '0', minutes = '0', seconds = '0'] = span;
  return ((Number(days) * 24 + Number(hours)) * 60 + Number(minutes)) * 60 + Number(seconds);
}

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function priceRange(node: Node | undefined): PriceRange | undefined {
  const set = asNode(node?.numberSet);
  if (!set) return undefined;
  return {
    minimum: number(attribute(set, 'minimum'), 0),
    maximum: number(attribute(set, 'maximum'), 0),
    step: number(attribute(set, 'step'), 0),
  };
}

function contentItems(param: Node | undefined): ContentItem[] {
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

function textItem(value: string): ContentItem {
  return { kind: 'text', value, source: 'inline', placement: 'screen', waitForFinish: true };
}

function paramsByName(question: Node): Map<string, Node> {
  const params = new Map<string, Node>();
  for (const param of asNodes(asNode(question.params)?.param)) {
    const name = attribute(param, 'name');
    if (name !== undefined) params.set(name, param);
  }
  return params;
}

function answerOptions(params: Map<string, Node>): AnswerOption[] | undefined {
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

function questionKind(type: string | undefined): QuestionKind {
  return KIND_ALIASES[type ?? ''] ?? oneOf(type, QUESTION_KINDS, 'simple');
}

/** The pack's logo: `@name` is one of its own images, anything else a link elsewhere. */
function logoOf(value: string | undefined): ContentItem | undefined {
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

function parseQuestion(node: Node): Question {
  const params = paramsByName(node);
  const right = asNode(node.right);
  const wrong = asNode(node.wrong);
  const comment = textOf(asNode(node.info)?.comments);
  const hostNote = textOf(asNode(node.info)?.showmanComments);

  const question: Question = {
    price: number(attribute(node, 'price'), 0),
    kind: questionKind(attribute(node, 'type')),
    prompt: contentItems(params.get('question')),
    answerContent: contentItems(params.get('answer')),
    // An empty <answer /> is normal: the answer may live entirely in answerContent.
    right: textList(right?.answer).filter((answer) => answer !== ''),
    wrong: textList(wrong?.answer).filter((answer) => answer !== ''),
  };

  if (comment !== '') question.comment = comment;
  if (hostNote !== '') question.hostNote = hostNote;

  const options = answerOptions(params);
  if (options) question.options = options;

  const answerSeconds = number(textOf(params.get('answerDuration')), Number.NaN);
  if (answerSeconds > 0) question.answerSeconds = answerSeconds;

  if (SECRET_KINDS.includes(question.kind)) {
    const theme = textOf(params.get('theme'));
    question.secret = {
      selectionMode: textOf(params.get('selectionMode')) || 'any',
      ...(theme === '' ? {} : { theme }),
      ...(priceRange(params.get('price')) ? { price: priceRange(params.get('price')) } : {}),
    };
  }

  const stake = priceRange(params.get('price'));
  if ((question.kind === 'stake' || question.kind === 'stakeAll') && stake) question.stake = stake;

  return question;
}

function parseTheme(node: Node): Theme {
  const comment = textOf(asNode(node.info)?.comments);
  return {
    name: attribute(node, 'name') ?? '',
    ...(comment === '' ? {} : { comment }),
    questions: asNodes(asNode(node.questions)?.question).map(parseQuestion),
  };
}

function parseRound(node: Node): Round {
  const comment = textOf(asNode(node.info)?.comments);
  return {
    name: attribute(node, 'name') ?? '',
    kind: attribute(node, 'type') === 'final' ? 'final' : 'normal',
    ...(comment === '' ? {} : { comment }),
    themes: asNodes(asNode(node.themes)?.theme).map(parseTheme),
  };
}

function manifest(node: Node): ManifestFile[] {
  return asNodes(asNode(node.files)?.file).flatMap((file) => {
    const name = attribute(file, 'name');
    if (name === undefined) return [];
    const hash = attribute(file, 'hash');
    return [{ name, ...(hash === undefined ? {} : { hash }) }];
  });
}

/** Reads a pack's `content.xml`. Pure: no zip, no filesystem, no network. */
export function parsePackage(xml: string): Pack {
  const document = asNode(parser.parse(xml));
  const pack = asNode(document?.package);
  if (!pack) throw new PackParseError('content.xml has no <package> element');

  const formatVersion = number(attribute(pack, 'version'), 0);
  if (formatVersion > SUPPORTED_FORMAT) {
    throw new PackParseError(
      `Pack format version ${formatVersion} is newer than this reader supports (${SUPPORTED_FORMAT}).`,
    );
  }

  const difficulty = number(attribute(pack, 'difficulty'), Number.NaN);
  const comment = textOf(asNode(pack.info)?.comments);
  const logo = logoOf(attribute(pack, 'logo'));

  return {
    id: attribute(pack, 'id') ?? '',
    name: attribute(pack, 'name') ?? '',
    formatVersion,
    ...(attribute(pack, 'date') === undefined ? {} : { date: attribute(pack, 'date') }),
    ...(Number.isFinite(difficulty) ? { difficulty } : {}),
    ...(attribute(pack, 'language') === undefined ? {} : { language: attribute(pack, 'language') }),
    tags: textList(asNode(pack.tags)?.tag).filter((tag) => tag !== ''),
    // Authors sit under <info> in a v5 pack, but older writers put them at the top level.
    authors: [
      ...textList(asNode(asNode(pack.info)?.authors)?.author),
      ...textList(asNode(pack.authors)?.author),
    ].filter((author) => author !== ''),
    ...(comment === '' ? {} : { comment }),
    ...(logo ? { logo } : {}),
    rounds: asNodes(asNode(pack.rounds)?.round).map(parseRound),
    files: manifest(pack),
  };
}
