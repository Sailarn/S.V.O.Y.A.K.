import {
  CONTENT_ENTRY,
  newPack,
  openSiq,
  parseXml,
  serializeXml,
  writeZip,
  type XmlDocument,
} from '@svoyak/siq/document';
import type { PackHandle } from '@/lib/editor/fileAccess';
import { record, startHistory } from '@/lib/editor/history';
import { sha256Hex } from '@/lib/editor/media';
import {
  listCopies,
  resumeWorkingCopy,
  startWorkingCopy,
  type WorkingCopy,
} from '@/lib/editor/workingCopy';
import type { StoreKit } from '@/state/editor/kit';
import { PACK_EXTENSIONS } from '@/state/editor/packFiles';
import type { AddedFile, DraftOffer, EditorState } from '@/state/editor/types';

/** The name a recovered pack goes by when its own was lost. */
const FALLBACK_FILE_NAME = `pack${PACK_EXTENSIONS.siq}`;

type TabActions = Pick<
  EditorState,
  | 'start'
  | 'open'
  | 'create'
  | 'select'
  | 'moveTab'
  | 'close'
  | 'restore'
  | 'discardDraft'
  | 'postponeDraft'
>;

/** The files a working copy kept from before, with their hashes. */
async function addedWithHashes(copy: WorkingCopy): Promise<Map<string, AddedFile>> {
  const kept = await copy.addedFiles();
  const hashed = await Promise.all(
    [...kept].map(async ([path, file]) => [path, { file, hash: await sha256Hex(file) }] as const),
  );
  return new Map(hashed);
}

/** Opening packs into tabs, closing them, and the drafts a closed editor left behind. */
export function tabActions(kit: StoreKit): TabActions {
  const { services, set, get, find, addPack, keepDraft, fail } = kit;

  const withoutDraft = (id: string) =>
    set((state) => ({ drafts: state.drafts.filter((each) => each.id !== id) }));

  const openOne = async (handle: PackHandle) => {
    for (const pack of get().packs) {
      if (pack.handle && (await pack.handle.isSameEntry(handle))) {
        set({ activeId: pack.id });
        return;
      }
    }
    let copy: WorkingCopy | null = null;
    try {
      copy = await startWorkingCopy(await services.storage(), await handle.getFile(), handle.name);
      const file = await openSiq(await copy.archive());
      await services.handles.remember(copy.id, handle);
      addPack({
        id: copy.id,
        handle,
        fileName: handle.name,
        file,
        history: startHistory(file.document),
        saved: file.document,
        copy,
        added: new Map(),
      });
    } catch (error) {
      await copy?.discard().catch(() => undefined);
      fail(error);
    }
  };

  /** A working copy of a pack made here, not read from a file. */
  const startNewCopy = async (document: XmlDocument, fileName: string) => {
    const archive = await writeZip([
      {
        kind: 'new',
        name: CONTENT_ENTRY,
        bytes: new TextEncoder().encode(serializeXml(document)),
        modified: new Date(),
      },
    ]);
    return startWorkingCopy(await services.storage(), archive, fileName);
  };

  return {
    start: async () => {
      const root = await services.storage();
      const held = new Set(await services.sessions.held());
      const open = new Set(get().packs.map((pack) => pack.id));
      const drafts: DraftOffer[] = [];
      for (const copy of await listCopies(root)) {
        if (held.has(copy.id) || open.has(copy.id)) continue;
        if (copy.draftSavedAt === null) {
          await (await resumeWorkingCopy(root, copy.id)).discard();
          await services.handles.forget(copy.id);
        } else {
          drafts.push({ id: copy.id, fileName: copy.fileName, savedAt: copy.draftSavedAt });
        }
      }
      set({ drafts });
    },

    open: async () => {
      try {
        for (const handle of await services.pickPacks()) await openOne(handle);
      } catch (error) {
        fail(error);
      }
    },

    create: async (details) => {
      try {
        const fileName = `${details.pack}${PACK_EXTENSIONS.siq}`;
        const copy = await startNewCopy(newPack(details), fileName);
        const file = await openSiq(await copy.archive());
        addPack({
          id: copy.id,
          handle: null,
          fileName,
          file,
          history: startHistory(file.document),
          saved: null,
          copy,
          added: new Map(),
        });
        keepDraft(copy.id);
      } catch (error) {
        fail(error);
      }
    },

    select: (id) => set({ activeId: id }),

    moveTab: (id, index) =>
      set((state) => {
        const pack = state.packs.find((each) => each.id === id);
        if (!pack) return state;
        const others = state.packs.filter((each) => each !== pack);
        return { packs: [...others.slice(0, index), pack, ...others.slice(index)] };
      }),

    close: async (id) => {
      const pack = find(id);
      if (!pack) return;
      kit.forgetDraft(id);
      const { packs, activeId } = get();
      const remaining = packs.filter((each) => each.id !== id);
      const index = packs.indexOf(pack);
      set({
        packs: remaining,
        activeId:
          activeId === id
            ? (remaining[Math.min(index, remaining.length - 1)]?.id ?? null)
            : activeId,
      });
      pack.release();
      await pack.copy.discard().catch(() => undefined);
      await services.handles.forget(id);
    },

    restore: async (id) => {
      try {
        const copy = await resumeWorkingCopy(await services.storage(), id);
        const file = await openSiq(await copy.archive());
        const draft = await copy.readDraft();
        const present = draft === null ? file.document : parseXml(draft);
        const offer = get().drafts.find((each) => each.id === id);
        withoutDraft(id);
        addPack({
          id,
          handle: await services.handles.recall(id),
          fileName: offer?.fileName ?? FALLBACK_FILE_NAME,
          file,
          history: record(startHistory(file.document), present),
          saved: file.document,
          copy,
          added: await addedWithHashes(copy),
        });
      } catch (error) {
        fail(error);
      }
    },

    discardDraft: async (id) => {
      withoutDraft(id);
      await (await resumeWorkingCopy(await services.storage(), id))
        .discard()
        .catch(() => undefined);
      await services.handles.forget(id);
    },

    postponeDraft: withoutDraft,
  };
}
