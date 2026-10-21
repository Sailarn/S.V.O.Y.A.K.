import {
  manifestOf,
  modulesUsed,
  openSiq,
  pathOfEntry,
  readZipEntry,
  saveSiq,
  withManifest,
  withoutModuleCells,
  type XmlDocument,
} from '@svoyak/siq/document';
import type { PackHandle } from '@/lib/editor/fileAccess';
import { sha256Hex } from '@/lib/editor/media';
import { PACK_EXTENSIONS } from '@/lib/packExtensions';
import type { StoreKit } from '@/state/editor/kit';
import {
  keptOnSave,
  MEDIA_FOLDER,
  savedModulePaths,
  unusedOf,
  withExtension,
} from '@/state/editor/packFiles';
import type { AddedFile, EditorPack, EditorState } from '@/state/editor/types';

type SaveActions = Pick<EditorState, 'save' | 'saveAs' | 'exportSiq'>;

/** The document listing every media file the saved archive will hold, when the pack keeps
 *  SIGame's list; known hashes kept, the rest computed (D-120). */
async function withListedFiles(
  pack: EditorPack,
  document: XmlDocument,
  added: readonly (readonly [string, AddedFile])[],
  removed: ReadonlySet<string>,
): Promise<XmlDocument> {
  const listed = manifestOf(document);
  if (!listed) return document;
  const files = new Map<string, string>();
  for (const entry of pack.file.entries) {
    const path = pathOfEntry(entry.name);
    if (!MEDIA_FOLDER.test(path) || removed.has(path)) continue;
    const bytes = async () =>
      new Blob([new Uint8Array(await readZipEntry(pack.file.archive, entry))]);
    files.set(path, listed.get(path) || (await sha256Hex(await bytes())));
  }
  for (const [path, file] of added) files.set(path, file.hash);
  return withManifest(document, files);
}

/** The pack written out with `document` as its text: the added files it uses, without the
 *  ones marked for removal that nothing uses again, nor `leftOut`. */
async function packed(
  pack: EditorPack,
  document: XmlDocument,
  leftOut: readonly string[] = [],
): Promise<{ written: Blob; listed: XmlDocument }> {
  const kept = keptOnSave(document);
  const added = [...pack.added].filter(([path]) => kept(path));
  // A file marked for removal but used again since is kept.
  const removed = new Set([...unusedOf(document, pack.removed), ...leftOut]);
  const listed = await withListedFiles(pack, document, added, removed);
  const files = new Map(added.map(([path, file]) => [path, file.file]));
  return { written: await saveSiq(pack.file, listed, files, removed), listed };
}

/** Saving a pack to its file, to another, or as a plain `.siq`. */
export function saveActions(kit: StoreKit): SaveActions {
  const { services, set, get, find, update, keepDraft, fail } = kit;

  /** Writes the pack into `handle`, then makes what was written the copy's archive. */
  const writeTo = async (id: string, handle: PackHandle): Promise<boolean> => {
    const pack = find(id);
    if (!pack) return false;
    set({ busy: true });
    try {
      const document = pack.history.present;
      const { written, listed } = await packed(pack, document);
      await services.writePack(handle, written);
      const archive = await pack.copy.replaceArchive(written);
      await pack.copy.clearAddedFiles();
      const reopened = await openSiq(archive);
      update(id, () => ({
        file: { ...reopened, document: listed },
        saved: document,
        handle,
        fileName: handle.name,
        added: new Map(),
        removed: new Set(),
      }));
      keepDraft(id);
      return true;
    } catch (error) {
      fail(error);
      return false;
    } finally {
      set({ busy: false });
    }
  };

  return {
    save: async (id) => {
      const handle = find(id)?.handle;
      return handle ? writeTo(id, handle) : get().saveAs(id);
    },

    saveAs: async (id) => {
      const pack = find(id);
      if (!pack) return false;
      try {
        const hasModules = modulesUsed(pack.history.present).length > 0;
        const extension = hasModules ? PACK_EXTENSIONS.svo : PACK_EXTENSIONS.siq;
        const target = await services.pickSaveTarget(withExtension(pack.fileName, extension));
        if (!target) return false;
        const written = await writeTo(id, target);
        if (written) await services.handles.remember(id, target);
        return written;
      } catch (error) {
        fail(error);
        return false;
      }
    },

    exportSiq: async (id) => {
      const pack = find(id);
      if (!pack) return false;
      try {
        const target = await services.pickSaveTarget(
          withExtension(pack.fileName, PACK_EXTENSIONS.siq),
        );
        if (!target) return false;
        set({ busy: true });
        const document = withoutModuleCells(pack.history.present);
        const { written } = await packed(pack, document, savedModulePaths(pack));
        await services.writePack(target, written);
        return true;
      } catch (error) {
        fail(error);
        return false;
      } finally {
        set({ busy: false });
      }
    },
  };
}
