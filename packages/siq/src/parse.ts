import { XMLParser } from 'fast-xml-parser';
import { upgradeLegacyPack } from './legacy/upgrade.ts';
import {
  type ContentItem,
  type ManifestFile,
  type Pack,
  QUESTION_KINDS,
  type Question,
  type QuestionKind,
  type Round,
  SECRET_KINDS,
  type Theme,
} from './model.ts';
import { answerOptions, contentItems, logoOf, paramsByName } from './parseContent.ts';
import { jsonOf, number, oneOf, priceRange, textList } from './parseValues.ts';
import {
  MODULE_ATTRIBUTE,
  MODULE_CONTENT_ELEMENT,
  MODULE_SETTINGS_ELEMENT,
  parseModuleRef,
  SEQUENTIAL_ORDER,
  THEME_ORDER_ATTRIBUTE,
  THEME_QUESTION_ATTRIBUTE,
} from './svoyak.ts';
import { asNode, asNodes, attribute, type Node, PACK_PARSER_OPTIONS, textOf } from './xmlNode.ts';

export { durationSeconds } from './parseValues.ts';

/** `.siq` version 5 — what every pack written by a current SIGame produces. */
export const SUPPORTED_FORMAT = 5;

export class PackParseError extends Error {}

/** The format's other names for types it already has. */
const KIND_ALIASES: Readonly<Record<string, QuestionKind>> = {
  forYourself: 'noRisk',
  withButton: 'simple',
};

const parser = new XMLParser(PACK_PARSER_OPTIONS);

function questionKind(type: string | undefined): QuestionKind {
  return KIND_ALIASES[type ?? ''] ?? oneOf(type, QUESTION_KINDS, 'simple');
}

/** A type the pack names that this reader does not know — none at all is a plain question,
 *  not an unknown one. */
function unknownTypeOf(type: string | undefined): string | undefined {
  if (!type || KIND_ALIASES[type] || QUESTION_KINDS.includes(type as QuestionKind)) {
    return undefined;
  }
  return type;
}

/** A module cell's module and its content and settings, when the question is one. */
function moduleCellOf(node: Node): Question['module'] {
  const ref = attribute(node, MODULE_ATTRIBUTE) ?? '';
  if (!parseModuleRef(ref)) return undefined;
  return {
    ref: ref.trim(),
    content: jsonOf(textOf(node[MODULE_CONTENT_ELEMENT])),
    settings: jsonOf(textOf(node[MODULE_SETTINGS_ELEMENT])),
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
  const unknownType = unknownTypeOf(attribute(node, 'type'));
  if (unknownType) question.unknownType = unknownType;
  if (hostNote !== '') question.hostNote = hostNote;

  const options = answerOptions(params);
  if (options) question.options = options;

  const answerType = textOf(params.get('answerType'));
  const deviation = number(textOf(params.get('answerDeviation')), 0);
  if (answerType === 'point') question.point = { deviation };
  if (answerType === 'number') question.number = { deviation: Math.max(0, deviation) };

  const answerSeconds = number(textOf(params.get('answerDuration')), Number.NaN);
  if (answerSeconds > 0) question.answerSeconds = answerSeconds;

  if (SECRET_KINDS.includes(question.kind)) {
    const theme = textOf(params.get('theme'));
    question.secret = {
      selectionMode: textOf(params.get('selectionMode')) || 'exceptCurrent',
      ...(theme === '' ? {} : { theme }),
      ...(priceRange(params.get('price')) ? { price: priceRange(params.get('price')) } : {}),
    };
  }

  const stake = priceRange(params.get('price'));
  if ((question.kind === 'stake' || question.kind === 'stakeAll') && stake) question.stake = stake;

  const module = moduleCellOf(node);
  if (module) question.module = module;

  return question;
}

/** The theme's question as the first line of a question that has only media (D-129):
 *  read by the host, as if the author had written it there. Any text of its own, and the
 *  question is left as written. */
function withThemeQuestion(question: Question, line: string): Question {
  const { prompt } = question;
  const hasText = prompt.some((item) => item.kind === 'text' && item.value.trim() !== '');
  const hasMedia = prompt.some((item) => item.kind !== 'text');
  if (line === '' || hasText || !hasMedia) return question;
  const asked: ContentItem = {
    kind: 'text',
    value: line,
    source: 'inline',
    placement: 'replic',
    waitForFinish: true,
  };
  return { ...question, prompt: [asked, ...prompt] };
}

function parseTheme(node: Node): Theme {
  const comment = textOf(asNode(node.info)?.comments);
  const line = (attribute(node, THEME_QUESTION_ATTRIBUTE) ?? '').trim();
  return {
    name: attribute(node, 'name') ?? '',
    ...(comment === '' ? {} : { comment }),
    ...(attribute(node, THEME_ORDER_ATTRIBUTE) === SEQUENTIAL_ORDER ? { sequential: true } : {}),
    questions: asNodes(asNode(node.questions)?.question)
      .map(parseQuestion)
      .map((question) => withThemeQuestion(question, line)),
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
  const written = asNode(document?.package);
  if (!written) throw new PackParseError('content.xml has no <package> element');

  const formatVersion = number(attribute(written, 'version'), 0);
  if (formatVersion > SUPPORTED_FORMAT) {
    throw new PackParseError(
      `Pack format version ${formatVersion} is newer than this reader supports (${SUPPORTED_FORMAT}).`,
    );
  }
  // An older pack is turned into today's shape first; nothing below reads the old one.
  const pack = formatVersion < SUPPORTED_FORMAT ? upgradeLegacyPack(written) : written;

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
