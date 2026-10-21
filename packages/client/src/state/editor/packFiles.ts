import { MODULES_FOLDER, moduleFolder, moduleRefOfPath, normaliseName } from '@svoyak/siq';
import {
  type MediaItemKind,
  mediaPath,
  modulesUsed,
  type PackFile,
  pathOfEntry,
  readZipEntry,
  usedMedia,
  type XmlDocument,
} from '@svoyak/siq/document';
import { mediaType } from '@/lib/editor/media';
import { type BundleRead, readBundle } from '@/lib/modules/bundle';
import type { EditorPack } from '@/state/editor/types';

/** Where a pack keeps its media; anything else in the archive is SIGame's own. */
export const MEDIA_FOLDER = /^(Images|Audio|Video|Html)\//;

export const PACK_EXTENSIONS = { siq: '.siq', svo: '.svo' } as const;
export type PackExtension = (typeof PACK_EXTENSIONS)[keyof typeof PACK_EXTENSIONS];

export function isDirty(pack: EditorPack): boolean {
  return pack.history.present !== pack.saved || pack.removed.size > 0;
}

/** The file name with another extension: `pack.siq` → `pack.svo`. */
export function withExtension(fileName: string, extension: PackExtension): string {
  return `${fileName.replace(/\.(siq|svo)$/i, '')}${extension}`;
}

/** The paths of the files in the pack's saved archive. */
export function savedPaths(pack: EditorPack): string[] {
  return pack.file.entries.map((entry) => pathOfEntry(entry.name));
}

/** The saved archive's module files: what a plain `.siq` leaves out. */
export function savedModulePaths(pack: EditorPack): string[] {
  return savedPaths(pack).filter((path) => path.startsWith(MODULES_FOLDER));
}

/** Every file path the pack holds: saved in its archive or added since. */
export function packPaths(pack: EditorPack): string[] {
  return [...new Set([...savedPaths(pack), ...pack.added.keys()])];
}

/** The pack's files as the next save would hold them, with their sizes: for the check. */
export function packFiles(pack: EditorPack): PackFile[] {
  const saved = pack.file.entries
    .map((entry) => ({ path: pathOfEntry(entry.name), size: entry.size }))
    .filter((file) => !pack.removed.has(file.path) && !pack.added.has(file.path));
  const added = [...pack.added].map(([path, file]) => ({ path, size: file.file.size }));
  return [...saved, ...added];
}

/** Paths nothing in the document uses, compared the way the game finds files. */
export function unusedOf(document: XmlDocument, paths: Iterable<string>): string[] {
  const used = new Set([...usedMedia(document)].map(normaliseName));
  return [...paths].filter((path) => !used.has(normaliseName(path)));
}

/** Every module the pack holds, by `<id>@<version>`: saved in its archive or added since. */
export function packModules(pack: EditorPack): string[] {
  const refs = packPaths(pack).flatMap((path) => moduleRefOfPath(path) ?? []);
  return [...new Set(refs)].sort();
}

/** One of the pack's modules, read and checked as «Тест модуля» reads one. */
export async function packModule(pack: EditorPack, ref: string): Promise<BundleRead> {
  const folder = moduleFolder(ref);
  const paths = packPaths(pack).filter((path) => path.startsWith(folder));
  const files = await Promise.all(
    paths.map(async (path) => {
      const blob = await mediaFile(pack, path);
      const bytes = blob ? new Uint8Array(await blob.arrayBuffer()) : new Uint8Array();
      return [path.slice(folder.length), bytes] as const;
    }),
  );
  return readBundle(new Map(files));
}

/** Whether an added file goes into the next save: media the pack's text uses, and the files
 *  of every module a cell plays. */
export function keptOnSave(document: XmlDocument): (path: string) => boolean {
  const media = usedMedia(document);
  const modules = modulesUsed(document).map(moduleFolder);
  return (path) => media.has(path) || modules.some((folder) => path.startsWith(folder));
}

/** A file from the pack: one added since saving, or one in its archive. */
export async function mediaFile(pack: EditorPack, path: string): Promise<Blob | null> {
  const added = pack.added.get(path);
  if (added) return added.file;
  const entry = pack.file.entries.find((each) => pathOfEntry(each.name) === path);
  if (!entry) return null;
  const bytes = new Uint8Array(await readZipEntry(pack.file.archive, entry));
  return new Blob([bytes], { type: mediaType(path) });
}

/** The names of the pack's files of a kind, saved and added. */
export function mediaNames(pack: EditorPack, kind: MediaItemKind): string[] {
  const folder = mediaPath(kind, '');
  return packPaths(pack)
    .filter((path) => path.startsWith(folder))
    .map((path) => path.slice(folder.length));
}
