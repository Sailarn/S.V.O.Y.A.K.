import { normaliseName } from '../media.ts';
import { MAX_MEDIA_FILE_BYTES, MAX_PICTURE_SIDE, MAX_VIDEO_SIDES, SIZE_LIMITS } from '../report.ts';
import { MODULE_ATTRIBUTE } from '../svoyak.ts';
import { contentItemsAt, contentPlaces, itemView, type MediaItemKind } from './content.ts';
import { attributeValue, childElement, childElements, textOf } from './edit.ts';
import { kindOfPath, mediaPath, usedMedia } from './manifest.ts';
import { isFinalRound } from './outline.ts';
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
  | 'largeFile'
  | 'leftOutFile'
  | 'largeVideo'
  | 'largePicture';

export interface PackWarning {
  kind: WarningKind;
  /** Where it is: a question, the pack (`[]`), or null for a file nothing points to. */
  path: ItemPath | null;
  /** The file, the link, or the type at fault; '' when the place says it all. */
  detail: string;
}

/** A picture's or a video's width and height. */
export interface Pixels {
  width: number;
  height: number;
}

/** A file in the pack, by its path and size; a picture's or a video's pixels once known. */
export interface PackFile {
  path: string;
  size: number;
  pixels?: Pixels;
}

/** Whether a file shows more than any screen at the table needs (D-188). */
function tooManyPixels(kind: MediaItemKind, { width, height }: Pixels): boolean {
  const long = Math.max(width, height);
  if (kind === 'video')
    return long > MAX_VIDEO_SIDES.long || Math.min(width, height) > MAX_VIDEO_SIDES.short;
  return kind === 'image' && long > MAX_PICTURE_SIDE;
}

const PIXELS_WARNING: Partial<Record<MediaItemKind, WarningKind>> = {
  video: 'largeVideo',
  image: 'largePicture',
};

function listOf(parent: XmlElement, container: string, item: string): XmlElement[] {
  const holder = childElement(parent, container);
  return holder ? childElements(holder, item) : [];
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
  // A module cell asks and answers in its module's own content (D-153).
  const module = attributeValue(question, MODULE_ATTRIBUTE) !== undefined;
  const asks = contentItemsAt(question, ['question'])
    .map(itemView)
    .some((view) => view.kind !== 'text' || view.value.trim() !== '');
  if (!module && !asks && type !== 'secretNoQuestion') {
    warnings.push({ kind: 'nothingToAsk', path, detail: '' });
  }

  const right = listOf(question, 'right', 'answer').some((answer) => textOf(answer).trim() !== '');
  if (!module && !right && contentItemsAt(question, ['answer']).length === 0) {
    warnings.push({ kind: 'noRightAnswer', path, detail: '' });
  }

  if (final && type !== '' && type !== 'simple') {
    warnings.push({ kind: 'misplacedType', path, detail: type });
  }
  return warnings;
}

/** The pack's problems, in the tree's order, then its files' (D-121). */
export function checkPack(document: XmlDocument, files: readonly PackFile[]): PackWarning[] {
  const root = rootOf(document);
  // Names are compared the way the game finds them: escaping, case and Unicode forms aside.
  const present = new Set(files.map((file) => normaliseName(file.path)));
  const warnings: PackWarning[] = [];

  for (const [round, roundElement] of listOf(root, 'rounds', 'round').entries()) {
    const final = isFinalRound(roundElement);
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
    const kind = kindOfPath(file.path);
    if (!kind) continue;
    if (!used.has(normaliseName(file.path))) {
      warnings.push({ kind: 'unusedFile', path: null, detail: file.path });
    }
    if (file.size > MAX_MEDIA_FILE_BYTES) {
      warnings.push({ kind: 'leftOutFile', path: null, detail: file.path });
    } else if (file.size > SIZE_LIMITS[kind]) {
      warnings.push({ kind: 'largeFile', path: null, detail: file.path });
    }
    const pixelsWarning = PIXELS_WARNING[kind];
    if (pixelsWarning && file.pixels && tooManyPixels(kind, file.pixels)) {
      warnings.push({ kind: pixelsWarning, path: null, detail: file.path });
    }
  }
  return warnings;
}
