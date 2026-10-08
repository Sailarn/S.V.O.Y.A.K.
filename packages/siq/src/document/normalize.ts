import { normaliseName } from '../media.ts';
import { SIZE_LIMITS } from '../report.ts';
import type { PackFile } from './check.ts';
import {
  contentItemsAt,
  contentPlaces,
  itemView,
  type MediaItemKind,
  updateContentItem,
  withItemText,
} from './content.ts';
import { withAttribute } from './edit.ts';
import { kindOfPath, usedMedia } from './manifest.ts';
import { type ItemPath, itemAt, itemCount } from './structure.ts';
import type { XmlDocument, XmlElement } from './xmlTree.ts';

/** A link the pack's questions point to, to become a file in the pack. */
export interface DownloadNeed {
  kind: 'download';
  url: string;
  mediaKind: MediaItemKind;
  places: ItemPath[];
}

/** A file to convert; `ifNeeded` only checks first (an MP4 may already play everywhere). */
export interface ConvertNeed {
  kind: 'convert';
  path: string;
  to: 'mp4' | 'mp3' | 'png';
  ifNeeded: boolean;
}

/** A picture over SIGame's size limit, to be scaled down. */
export interface ShrinkNeed {
  kind: 'shrink';
  path: string;
}

export type NormalizationNeed = DownloadNeed | ConvertNeed | ShrinkNeed;

const PLAYABLE_VIDEO = new Set(['mp4', 'm4v']);
const PLAYABLE_AUDIO = new Set(['mp3', 'm4a', 'aac']);
const ODD_PICTURES = new Set(['bmp', 'tif', 'tiff', 'heic', 'ico']);
const SHRINKABLE_PICTURES = new Set(['jpg', 'jpeg', 'png', 'webp']);

function extensionOf(path: string): string {
  const dot = path.lastIndexOf('.');
  return dot > path.lastIndexOf('/') ? path.slice(dot + 1).toLowerCase() : '';
}

/** Every question's path, in the tree's order. */
function questionPaths(document: XmlDocument): ItemPath[] {
  const paths: ItemPath[] = [];
  for (let round = 0; round < itemCount(document, []); round++) {
    for (let theme = 0; theme < itemCount(document, [round]); theme++) {
      for (let question = 0; question < itemCount(document, [round, theme]); question++) {
        paths.push([round, theme, question]);
      }
    }
  }
  return paths;
}

function downloadNeeds(document: XmlDocument): DownloadNeed[] {
  const needs = new Map<string, DownloadNeed>();
  for (const path of questionPaths(document)) {
    const question = itemAt(document, path);
    if (!question) continue;
    for (const place of contentPlaces(question)) {
      for (const view of contentItemsAt(question, place).map(itemView)) {
        if (view.kind === 'text' || view.inPack || !/^https?:\/\//i.test(view.value)) continue;
        const key = `${view.kind} ${view.value}`;
        const need = needs.get(key) ?? {
          kind: 'download',
          url: view.value,
          mediaKind: view.kind,
          places: [],
        };
        if (!need.places.some((each) => each.join() === path.join())) need.places.push(path);
        needs.set(key, need);
      }
    }
  }
  return [...needs.values()];
}

function fileNeed(file: PackFile): ConvertNeed | ShrinkNeed | null {
  const kind = kindOfPath(file.path);
  const extension = extensionOf(file.path);
  if (kind === 'video') {
    return { kind: 'convert', path: file.path, to: 'mp4', ifNeeded: PLAYABLE_VIDEO.has(extension) };
  }
  if (kind === 'audio' && !PLAYABLE_AUDIO.has(extension)) {
    return { kind: 'convert', path: file.path, to: 'mp3', ifNeeded: false };
  }
  if (kind === 'image' && ODD_PICTURES.has(extension)) {
    return { kind: 'convert', path: file.path, to: 'png', ifNeeded: false };
  }
  if (kind === 'image' && SHRINKABLE_PICTURES.has(extension) && file.size > SIZE_LIMITS.image) {
    return { kind: 'shrink', path: file.path };
  }
  return null;
}

/** What normalizing would do to a pack (D-112, D-122): its links downloaded; its used video,
 *  sound and odd pictures converted (an MP4 only checked); its oversized pictures shrunk. */
export function normalizationNeeds(
  document: XmlDocument,
  files: readonly PackFile[],
): NormalizationNeed[] {
  const used = new Set([...usedMedia(document)].map(normaliseName));
  const fileNeeds = files
    .filter((file) => used.has(normaliseName(file.path)))
    .map(fileNeed)
    .filter((need) => need !== null);
  return [...downloadNeeds(document), ...fileNeeds];
}

/** The reasons to offer normalizing on opening a pack: an MP4 that may well be fine is not
 *  one of them. */
export function offerReasons(needs: readonly NormalizationNeed[]): {
  links: number;
  conversions: number;
  largePictures: number;
} {
  return {
    links: needs.filter((need) => need.kind === 'download').length,
    conversions: needs.filter((need) => need.kind === 'convert' && !need.ifNeeded).length,
    largePictures: needs.filter((need) => need.kind === 'shrink').length,
  };
}

/** The question with every item linking to `url` (as a `kind`) made the pack's own
 *  `fileName`; where and how long each plays stays as it was (D-122). */
export function withLinkAsFile(
  question: XmlElement,
  url: string,
  kind: MediaItemKind,
  fileName: string,
): XmlElement {
  let owned = question;
  for (const place of contentPlaces(question)) {
    for (const [index, item] of contentItemsAt(question, place).entries()) {
      const view = itemView(item);
      if (view.inPack || view.kind !== kind || view.value.trim() !== url) continue;
      owned = updateContentItem(owned, place, index, (each) =>
        withAttribute(withItemText(each, fileName), 'isRef', 'True'),
      );
    }
  }
  return owned;
}
