import {
  type ContentItem,
  type ContentKind,
  everyQuestion,
  type MediaKind,
  type Pack,
} from './model.ts';

/** Where a pack keeps each kind of asset. The reference never names the folder — the
 *  item's type does. */
const FOLDERS: Record<MediaKind, string> = {
  image: 'Images',
  audio: 'Audio',
  video: 'Video',
  html: 'Texts',
};

export interface MediaReference {
  kind: MediaKind;
  /** The name as the question wrote it, folder not included. */
  name: string;
  /** Where the file should live inside the pack. */
  path: string;
}

export interface ResolvedMedia {
  reference: MediaReference;
  /** The zip entry that actually holds it, spelled as the archive spells it. */
  entry: string;
}

export interface MediaResolution {
  resolved: ResolvedMedia[];
  /** References with no file in the archive. The host is told; the pack still plays. */
  missing: MediaReference[];
  /** Files in the archive no question points at. Harmless, but worth reporting. */
  unused: string[];
}

/** SIGame writes these itself; they are not assets and are never "unused". */
const BOOKKEEPING = new Set(['content.xml', 'quality.marker', '[content_types].xml']);

export function isBookkeeping(entry: string): boolean {
  return BOOKKEEPING.has(normaliseName(entry));
}

export function isMediaKind(kind: ContentKind): kind is MediaKind {
  return kind in FOLDERS;
}

export function folderFor(kind: MediaKind): string {
  return FOLDERS[kind];
}

/** Archive entries are URI-escaped (`i%20(99).jpg`) while references are not, the same
 *  name can arrive in different Unicode normalisations, and case is unreliable across the
 *  machines a pack has travelled through. Everything is compared through this. */
export function normaliseName(name: string): string {
  let decoded = name;
  try {
    decoded = decodeURIComponent(name.replace(/\+/g, '%2B'));
  } catch {
    // A stray % that isn't an escape: compare the raw name instead.
  }
  return decoded.normalize('NFC').replace(/\\/g, '/').toLowerCase();
}

function referenceOf(item: ContentItem): MediaReference | undefined {
  if (item.source !== 'pack' || !isMediaKind(item.kind)) return undefined;
  // Older packs mark a reference with a leading @ instead of the isRef attribute.
  const name = item.value.startsWith('@') ? item.value.slice(1) : item.value;
  if (name === '') return undefined;
  return { kind: item.kind, name, path: `${folderFor(item.kind)}/${name}` };
}

/** Every file the pack's questions point at, in the order they are played. */
export function mediaReferences(pack: Pack): MediaReference[] {
  const references: MediaReference[] = [];
  for (const question of everyQuestion(pack)) {
    for (const item of [...question.prompt, ...question.answerContent]) {
      const reference = referenceOf(item);
      if (reference) references.push(reference);
    }
    for (const option of question.options ?? []) {
      for (const item of option.content) {
        const reference = referenceOf(item);
        if (reference) references.push(reference);
      }
    }
  }
  return references;
}

/** Matches what the questions ask for against what the archive holds. */
export function resolveMedia(pack: Pack, entries: readonly string[]): MediaResolution {
  const byNormalisedPath = new Map<string, string>();
  for (const entry of entries) byNormalisedPath.set(normaliseName(entry), entry);

  const resolved: ResolvedMedia[] = [];
  const missing: MediaReference[] = [];
  const used = new Set<string>();
  const seen = new Set<string>();

  for (const reference of mediaReferences(pack)) {
    const key = normaliseName(reference.path);
    if (seen.has(key)) continue;
    seen.add(key);

    const entry = byNormalisedPath.get(key);
    if (entry === undefined) {
      missing.push(reference);
      continue;
    }
    used.add(entry);
    resolved.push({ reference, entry });
  }

  const unused = entries.filter((entry) => !used.has(entry) && !isBookkeeping(entry));

  return { resolved, missing, unused };
}
