import { folderFor } from '../media.ts';
import { elementOf, withPart } from './children.ts';
import type { MediaItemKind } from './content.ts';
import { attributeValue, childElement, childElements, textOf, withRoot } from './edit.ts';
import { encodeAttribute } from './text.ts';
import { rootOf, type XmlDocument, type XmlElement } from './xmlTree.ts';

/** Where a file of a kind lives in the pack: `Images/boat.png`. Names are unescaped. */
export function mediaPath(kind: MediaItemKind, fileName: string): string {
  return `${folderFor(kind)}/${fileName}`;
}

/** A path as SIGame names its zip entry: URI-escaped (`Uri.EscapeUriString`), which it
 *  undoes on reading (D-120). */
export function entryNameOf(path: string): string {
  return encodeURI(path);
}

/** An entry's path, unescaped; a name that isn't an escape (`100%.png`) as it is. */
export function pathOfEntry(entryName: string): string {
  try {
    return decodeURIComponent(entryName);
  } catch {
    return entryName;
  }
}

/** The pack's list of media files and their SHA-256 hashes, or null for a pack without one
 *  (only newer SIGames write it). */
export function manifestOf(document: XmlDocument): Map<string, string> | null {
  const files = childElement(rootOf(document), 'files');
  if (!files) return null;
  return new Map(
    childElements(files, 'file').flatMap((file) => {
      const name = attributeValue(file, 'name');
      return name === undefined ? [] : [[name, attributeValue(file, 'hash') ?? ''] as const];
    }),
  );
}

/** The pack listing exactly these files, in SIGame's order (ordinal by name). */
export function withManifest(
  document: XmlDocument,
  files: ReadonlyMap<string, string>,
): XmlDocument {
  const listed = [...files]
    .sort(([first], [second]) => (first < second ? -1 : first > second ? 1 : 0))
    .map(
      ([name, hash]) => `<file name="${encodeAttribute(name)}" hash="${encodeAttribute(hash)}" />`,
    )
    .join('');
  return withRoot(
    document,
    withPart(rootOf(document), 'files', elementOf(`<files>${listed}</files>`)),
  );
}

const MEDIA_KINDS: readonly MediaItemKind[] = ['image', 'audio', 'video', 'html'];

function isMediaKind(kind: string | undefined): kind is MediaItemKind {
  return MEDIA_KINDS.some((each) => each === kind);
}

function collectItems(element: XmlElement, into: XmlElement[]): XmlElement[] {
  for (const child of element.children) {
    if (child.kind !== 'element') continue;
    if (child.name === 'item') into.push(child);
    else collectItems(child, into);
  }
  return into;
}

/** Every file in the pack something uses: content items marked as the pack's own, and the
 *  logo (`@name`). Paths unescaped, `Images/boat.png`. */
export function usedMedia(document: XmlDocument): Set<string> {
  const root = rootOf(document);
  const used = new Set<string>();
  const logo = attributeValue(root, 'logo');
  if (logo?.startsWith('@')) used.add(mediaPath('image', logo.slice(1)));
  for (const item of collectItems(root, [])) {
    const kind = attributeValue(item, 'type');
    if (!isMediaKind(kind) || attributeValue(item, 'isRef')?.toLowerCase() !== 'true') continue;
    const name = textOf(item).trim();
    if (name) used.add(mediaPath(kind, name.startsWith('@') ? name.slice(1) : name));
  }
  return used;
}
