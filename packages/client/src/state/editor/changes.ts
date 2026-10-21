import { moduleFolder } from '@svoyak/siq';
import { type MediaItemKind, manifestOf, mediaPath } from '@svoyak/siq/document';
import { record, redo, undo } from '@/lib/editor/history';
import { freeName, sha256Hex } from '@/lib/editor/media';
import { moduleFiles, readBundle } from '@/lib/modules/bundle';
import type { StoreKit } from '@/state/editor/kit';
import {
  MEDIA_FOLDER,
  mediaFile,
  mediaNames,
  packPaths,
  savedPaths,
  unusedOf,
} from '@/state/editor/packFiles';
import type { EditorPack, EditorState } from '@/state/editor/types';

/** The name a file goes by when its own has nothing usable in it. */
const UNNAMED_FILE = 'file';

type ChangeActions = Pick<
  EditorState,
  | 'edit'
  | 'undo'
  | 'redo'
  | 'addMedia'
  | 'addModule'
  | 'removeUnusedFiles'
  | 'removeFile'
  | 'applyNormalized'
>;

/** The name an added file goes by: one the pack already holds with the same bytes, or its
 *  own name, numbered if different bytes have it. `known` when nothing needs adding. */
async function nameFor(
  pack: EditorPack,
  kind: MediaItemKind,
  file: File,
  hash: string,
): Promise<{ name: string; known: boolean }> {
  const folder = mediaPath(kind, '');
  const inFolder = (path: string) => (path.startsWith(folder) ? path.slice(folder.length) : null);
  for (const [path, added] of pack.added) {
    const name = inFolder(path);
    if (name !== null && added.hash === hash) return { name, known: true };
  }
  const names = new Set(mediaNames(pack, kind));
  for (const [path, listedHash] of manifestOf(pack.history.present) ?? []) {
    const name = inFolder(path);
    if (name !== null && listedHash === hash && names.has(name)) return { name, known: true };
  }
  const wanted = file.name.replace(/[\\/]/g, '_') || UNNAMED_FILE;
  if (names.has(wanted)) {
    const existing = await mediaFile(pack, mediaPath(kind, wanted));
    if (existing && (await sha256Hex(existing)) === hash) return { name: wanted, known: true };
  }
  return { name: freeName(wanted, names), known: false };
}

/** Edits to a pack's text and its files, and undoing them. */
export function changeActions(kit: StoreKit): ChangeActions {
  const { get, find, update, changeHistory, fail } = kit;

  return {
    edit: (id, document) => changeHistory(id, (history) => record(history, document)),
    undo: (id) => changeHistory(id, undo),
    redo: (id) => changeHistory(id, redo),

    addMedia: async (id, kind, file) => {
      const pack = find(id);
      if (!pack) return null;
      try {
        const hash = await sha256Hex(file);
        const { name, known } = await nameFor(pack, kind, file, hash);
        if (known) return name;
        const path = mediaPath(kind, name);
        await pack.copy.addFile(path, file);
        update(id, (current) => ({ added: new Map(current.added).set(path, { file, hash }) }));
        return name;
      } catch (error) {
        fail(error);
        return null;
      }
    },

    addModule: async (id, raw) => {
      const pack = find(id);
      const read = readBundle(raw);
      if (!pack || !read.ok) return { ok: false, problems: read.ok ? [] : read.problems };
      const { manifest } = read.bundle;
      const ref = `${manifest.id}@${manifest.version}`;
      try {
        // The same version brought in again replaces the one in the pack, file for file:
        // whatever the new one no longer has goes on the next save.
        const folder = moduleFolder(ref);
        const files = moduleFiles(raw);
        const incoming = new Set([...files.keys()].map((path) => `${folder}${path}`));
        const stale = packPaths(pack).filter(
          (path) => path.startsWith(folder) && !incoming.has(path),
        );
        const added = new Map([...pack.added].filter(([path]) => !stale.includes(path)));
        for (const [path, bytes] of files) {
          const file = new File([new Uint8Array(bytes)], path.split('/').pop() ?? path);
          const inPack = `${folder}${path}`;
          await pack.copy.addFile(inPack, file);
          added.set(inPack, { file, hash: await sha256Hex(file) });
        }
        update(id, (current) => ({ added, removed: new Set([...current.removed, ...stale]) }));
        return { ok: true, ref };
      } catch (error) {
        fail(error);
        return { ok: false, problems: [] };
      }
    },

    removeUnusedFiles: (id) => {
      const pack = find(id);
      if (!pack) return;
      const media = savedPaths(pack).filter((path) => MEDIA_FOLDER.test(path));
      update(id, () => ({ removed: new Set(unusedOf(pack.history.present, media)) }));
    },

    removeFile: (id, path) => {
      const pack = find(id);
      if (!pack || unusedOf(pack.history.present, [path]).length === 0) return;
      update(id, (current) => ({ removed: new Set(current.removed).add(path) }));
    },

    applyNormalized: (id, result) => {
      get().edit(id, result.document);
      // A save keeps any of these something still uses (D-121).
      update(id, (pack) => ({ removed: new Set([...pack.removed, ...result.removed]) }));
    },
  };
}
