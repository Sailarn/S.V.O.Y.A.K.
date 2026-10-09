import { attributeValue, childElement, childElements, textOf } from './edit.ts';
import { isSequentialTheme } from './themeSettings.ts';
import { rootOf, type XmlDocument, type XmlElement } from './xmlTree.ts';

export interface QuestionOutline {
  price: number;
  /** The first text of its question, for a row in the tree; '' when it has none. */
  preview: string;
  /** Whether it asks something: SIQuester's filled question. */
  filled: boolean;
}

export interface ThemeOutline {
  name: string;
  /** Played in order (D-128). */
  sequential: boolean;
  questions: QuestionOutline[];
}

export interface RoundOutline {
  name: string;
  final: boolean;
  themes: ThemeOutline[];
}

/** What the editor's tree and its counter show of a pack. Read from the tree on demand,
 *  never stored: the tree is the one truth (D-114). */
export interface PackOutline {
  name: string;
  rounds: RoundOutline[];
  total: number;
  filled: number;
}

/** The longest preview a question row shows. */
const PREVIEW_LENGTH = 80;

/** `<container><item/>…</container>` under `parent`: its items, or none. */
function listOf(parent: XmlElement, container: string, item: string): XmlElement[] {
  const holder = childElement(parent, container);
  return holder ? childElements(holder, item) : [];
}

function nameOf(element: XmlElement): string {
  return attributeValue(element, 'name') ?? '';
}

/** Every item of a question's own content, whatever its kind. */
function contentItems(question: XmlElement): XmlElement[] {
  const content = listOf(question, 'params', 'param').find(
    (param) => attributeValue(param, 'name') === 'question',
  );
  return content ? childElements(content, 'item') : [];
}

/** The text items of a question's own content, in order. */
function questionTexts(question: XmlElement): string[] {
  return contentItems(question)
    .filter((item) => (attributeValue(item, 'type') ?? 'text') === 'text')
    .map((item) => textOf(item).trim());
}

function questionOutline(question: XmlElement): QuestionOutline {
  return {
    price: Number(attributeValue(question, 'price') ?? 0) || 0,
    preview: (questionTexts(question).find((text) => text !== '') ?? '').slice(0, PREVIEW_LENGTH),
    filled: contentItems(question).some((item) => textOf(item).trim() !== ''),
  };
}

export function outlineOf(document: XmlDocument): PackOutline {
  const root = rootOf(document);
  const rounds = listOf(root, 'rounds', 'round').map((round) => ({
    name: nameOf(round),
    final: attributeValue(round, 'type') === 'final',
    themes: listOf(round, 'themes', 'theme').map((theme) => ({
      name: nameOf(theme),
      sequential: isSequentialTheme(theme),
      questions: listOf(theme, 'questions', 'question').map(questionOutline),
    })),
  }));
  const questions = rounds.flatMap((round) => round.themes.flatMap((theme) => theme.questions));
  return {
    name: nameOf(root),
    rounds,
    total: questions.length,
    filled: questions.filter((question) => question.filled).length,
  };
}

/** The pack's name alone: cheap enough for every tab on every render. */
export function packTitle(document: XmlDocument): string {
  return nameOf(rootOf(document));
}
