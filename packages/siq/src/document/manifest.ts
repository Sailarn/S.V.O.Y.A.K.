import { folderFor, normaliseName } from '../media.ts';
import { elementOf, withPart } from './children.ts';
import type { MediaItemKind } from './content.ts';
import { attributeValue, childElement, childElements, textOf, withRoot } from './edit.ts';
import { moduleCellOf } from './module.ts';
import { encodeAttribute, encodeText } from './text.ts';
import { rootOf, type XmlDocument, type XmlElement } from './xmlTree.ts';

const FOLDER_KINDS: Readonly<Record<string, MediaItemKind>> = {
  Images: 'image',
  Audio: 'audio',
  Video: 'video',
  Html: 'html',
};

/** The kind of file a pack path holds, by its folder; undefined outside the media folders. */
export function kindOfPath(path: string): MediaItemKind | undefined {
  return FOLDER_KINDS[path.slice(0, path.indexOf('/'))];
}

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

/** The pack path an item refers to, when it is one of the pack's own files. */
function itemPath(item: XmlElement): string | null {
  const kind = attributeValue(item, 'type');
  if (!isMediaKind(kind) || attributeValue(item, 'isRef')?.toLowerCase() !== 'true') return null;
  const name = textOf(item).trim();
  if (!name) return null;
  return mediaPath(kind, name.startsWith('@') ? name.slice(1) : name);
}

/** A file's name as a module cell's form stores one: no folder, an extension. */
const FILE_NAME = /^[^/\\]+\.[a-z0-9]{2,4}$/i;

/** The strings anywhere inside a JSON value. */
function stringsIn(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(stringsIn);
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(stringsIn);
  return [];
}

/** The pack's audio a module cell inside `element` may name — music under a set, chosen in
 *  its form (D-158). The form's schema isn't at hand here, so every value that reads as a file
 *  name counts: one naming no file of the pack keeps nothing. */
function moduleAudioIn(element: XmlElement, into: string[]): string[] {
  for (const child of element.children) {
    if (child.kind !== 'element') continue;
    const cell = child.name === 'question' ? moduleCellOf(child) : null;
    if (!cell) {
      moduleAudioIn(child, into);
      continue;
    }
    for (const text of stringsIn([cell.content, cell.settings])) {
      if (FILE_NAME.test(text)) into.push(mediaPath('audio', text));
    }
  }
  return into;
}

/** Every file in the pack something inside `element` uses (a round, a theme, a question),
 *  paths unescaped: `Images/boat.png`. */
export function usedMediaIn(element: XmlElement): Set<string> {
  const used = new Set<string>();
  for (const item of collectItems(element, [])) {
    const path = itemPath(item);
    if (path) used.add(path);
  }
  for (const path of moduleAudioIn(element, [])) used.add(path);
  return used;
}

/** How many times each file is used by the pack's content. */
export function mediaUses(document: XmlDocument): Map<string, number> {
  const uses = new Map<string, number>();
  for (const item of collectItems(rootOf(document), [])) {
    const path = itemPath(item);
    if (path) uses.set(path, (uses.get(path) ?? 0) + 1);
  }
  return uses;
}

/** Every file the pack uses: its content's and its logo (`@name`). */
export function usedMedia(document: XmlDocument): Set<string> {
  const root = rootOf(document);
  const used = usedMediaIn(root);
  const logo = attributeValue(root, 'logo');
  if (logo?.startsWith('@')) used.add(mediaPath('image', logo.slice(1)));
  return used;
}

/** The element with its references following files' new names (old path to new path):
 *  a piece moved into another pack, where a name it used was taken. */
export function withRenamedMedia(
  element: XmlElement,
  renames: ReadonlyMap<string, string>,
): XmlElement {
  if (renames.size === 0) return element;
  return renamedWithin(
    element,
    new Map([...renames].map(([from, to]) => [normaliseName(from), to])),
  );
}

/** `withRenamedMedia` with its names compared the way the game finds files. */
function renamedWithin(element: XmlElement, renames: ReadonlyMap<string, string>): XmlElement {
  const children = element.children.map((child) => {
    if (child.kind !== 'element') return child;
    if (child.name !== 'item') return renamedWithin(child, renames);
    const path = itemPath(child);
    const renamed = path === null ? undefined : renames.get(normaliseName(path));
    if (renamed === undefined) return child;
    const name = renamed.slice(renamed.indexOf('/') + 1);
    return { ...child, children: [{ kind: 'text' as const, raw: encodeText(name) }] };
  });
  return { ...element, children };
}
