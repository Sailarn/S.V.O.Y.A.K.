import { normaliseName } from '../media.ts';
import { SIZE_LIMITS } from '../report.ts';
import { type ContentPlace, contentItemsAt, itemView, type MediaItemKind } from './content.ts';
import { attributeValue, childElement, childElements, textOf } from './edit.ts';
import { mediaPath, usedMedia } from './manifest.ts';
import { optionLabels } from './question.ts';
import type { ItemPath } from './structure.ts';
import { rootOf, type XmlDocument, type XmlElement } from './xmlTree.ts';

/** What the pack check finds (D-121): never a reason to refuse a pack (D-110). */
export type WarningKind =
  | 'missingFile'
  | 'externalLink'
  | 'nothingToAsk'
  | 'noRightAnswer'
  | 'misplacedType'
  | 'missingLogo'
  | 'unusedFile'
  | 'largeFile';

export interface PackWarning {
  kind: WarningKind;
  /** Where it is: a question, the pack (`[]`), or null for a file nothing points to. */
  path: ItemPath | null;
  /** The file, the link, or the type at fault; '' when the place says it all. */
  detail: string;
}

/** A file in the pack, by its path and size. */
export interface PackFile {
  path: string;
  size: number;
}

const FOLDER_KINDS: Record<string, MediaItemKind> = {
  Images: 'image',
  Audio: 'audio',
  Video: 'video',
  Html: 'html',
};

function listOf(parent: XmlElement, container: string, item: string): XmlElement[] {
  const holder = childElement(parent, container);
  return holder ? childElements(holder, item) : [];
}

/** Every content place a question has: its own, its answer's, its options'. */
function contentPlaces(question: XmlElement): ContentPlace[] {
  return [
    ['question'],
    ['answer'],
    ...optionLabels(question).map((label) => ['answerOptions', label]),
  ];
}

function questionWarnings(
  question: XmlElement,
  path: ItemPath,
  final: boolean,
  files: ReadonlySet<string>,
): PackWarning[] {
  const warnings: PackWarning[] = [];
  for (const place of contentPlaces(question)) {
    for (const view of contentItemsAt(question, place).map(itemView)) {
      if (view.kind === 'text') continue;
      if (!view.inPack) {
        warnings.push({ kind: 'externalLink', path, detail: view.value });
        continue;
      }
      const file = mediaPath(view.kind, view.value.replace(/^@/, ''));
      if (!files.has(normaliseName(file))) {
        warnings.push({ kind: 'missingFile', path, detail: file });
      }
    }
  }

  const type = attributeValue(question, 'type') ?? '';
  const asks = contentItemsAt(question, ['question'])
    .map(itemView)
    .some((view) => view.kind !== 'text' || view.value.trim() !== '');
  if (!asks && type !== 'secretNoQuestion') {
    warnings.push({ kind: 'nothingToAsk', path, detail: '' });
  }

  const right = listOf(question, 'right', 'answer').some((answer) => textOf(answer).trim() !== '');
  if (!right && contentItemsAt(question, ['answer']).length === 0) {
    warnings.push({ kind: 'noRightAnswer', path, detail: '' });
  }

  if (final && type !== '' && type !== 'simple') {
    warnings.push({ kind: 'misplacedType', path, detail: type });
  }
  return warnings;
}

function kindOfFile(path: string): MediaItemKind | undefined {
  return FOLDER_KINDS[path.slice(0, path.indexOf('/'))];
}

/** The pack's problems, in the tree's order, then its files' (D-121). */
export function checkPack(document: XmlDocument, files: readonly PackFile[]): PackWarning[] {
  const root = rootOf(document);
  // Names are compared the way the game finds them: escaping, case and Unicode forms aside.
  const present = new Set(files.map((file) => normaliseName(file.path)));
  const warnings: PackWarning[] = [];

  for (const [round, roundElement] of listOf(root, 'rounds', 'round').entries()) {
    const final = attributeValue(roundElement, 'type') === 'final';
    for (const [theme, themeElement] of listOf(roundElement, 'themes', 'theme').entries()) {
      for (const [question, questionElement] of listOf(
        themeElement,
        'questions',
        'question',
      ).entries()) {
        warnings.push(
          ...questionWarnings(questionElement, [round, theme, question], final, present),
        );
      }
    }
  }

  const logo = attributeValue(root, 'logo');
  if (logo?.startsWith('@')) {
    const file = mediaPath('image', logo.slice(1));
    if (!present.has(normaliseName(file))) {
      warnings.push({ kind: 'missingLogo', path: [], detail: file });
    }
  }

  const used = new Set([...usedMedia(document)].map(normaliseName));
  for (const file of files) {
    const kind = kindOfFile(file.path);
    if (!kind) continue;
    if (!used.has(normaliseName(file.path))) {
      warnings.push({ kind: 'unusedFile', path: null, detail: file.path });
    }
    if (file.size > SIZE_LIMITS[kind]) {
      warnings.push({ kind: 'largeFile', path: null, detail: file.path });
    }
  }
  return warnings;
}
