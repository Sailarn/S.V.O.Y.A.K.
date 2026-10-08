import {
  CONTENT_ENTRY,
  type NewPackDetails,
  newPack,
  openSiq,
  PackParseError,
  PackTooNewError,
  parseXml,
  type SiqFile,
  saveSiq,
  serializeXml,
  writeZip,
  type XmlDocument,
  ZipFormatError,
} from '@svoyak/siq/document';
import { create, type StoreApi, type UseBoundStore } from 'zustand';
import {
  type PackHandle,
  PermissionDeniedError,
  pickPacks,
  pickSaveTarget,
  writePack,
} from '@/lib/editor/fileAccess';
import { type HandleMemory, handleMemory } from '@/lib/editor/handleMemory';
import {
  canRedo,
  canUndo,
  type History,
  record,
  redo,
  startHistory,
  undo,
} from '@/lib/editor/history';
import { type SessionLocks, sessionLocks } from '@/lib/editor/sessionLocks';
import {
  type Directory,
  listCopies,
  resumeWorkingCopy,
  startWorkingCopy,
  type WorkingCopy,
} from '@/lib/editor/workingCopy';

/** Everything the store reaches outside itself for — the browser's, or a test's fakes. */
export interface EditorServices {
  pickPacks(): Promise<PackHandle[]>;
  pickSaveTarget(suggestedName: string): Promise<PackHandle | null>;
  writePack(handle: PackHandle, pack: Blob): Promise<void>;
  storage(): Promise<Directory>;
  handles: HandleMemory;
  sessions: SessionLocks;
}

/** A pack open in a tab. */
export interface EditorPack {
  /** Its working copy's id. */
  id: string;
  /** The file it saves to; null after a recovery that lost it, and Save becomes Save as. */
  handle: PackHandle | null;
  fileName: string;
  file: SiqFile;
  history: History<XmlDocument>;
  /** The tree as it is on disk: the pack is changed while the present one isn't it. Null
   *  for a new pack never saved. */
  saved: XmlDocument | null;
  copy: WorkingCopy;
  release: () => void;
}

/** Unsaved changes a closed editor left behind (D-112). */
export interface DraftOffer {
  id: string;
  fileName: string;
  savedAt: number;
}

export type EditorError = 'notPack' | 'tooNew' | 'denied' | 'failed';

export interface EditorState {
  packs: EditorPack[];
  activeId: string | null;
  drafts: DraftOffer[];
  error: EditorError | null;
  busy: boolean;
  /** Finds what a closed editor left: offers its drafts, clears the rest. */
  start(): Promise<void>;
  open(): Promise<void>;
  /** A new pack in SIGame's standard shape, in a tab of its own, with no file yet. */
  create(details: NewPackDetails): Promise<void>;
  select(id: string): void;
  edit(id: string, document: XmlDocument): void;
  undo(id: string): void;
  redo(id: string): void;
  save(id: string): Promise<boolean>;
  saveAs(id: string): Promise<boolean>;
  close(id: string): Promise<void>;
  restore(id: string): Promise<void>;
  discardDraft(id: string): Promise<void>;
  /** Asks again next time instead of now. */
  postponeDraft(id: string): void;
  dismissError(): void;
}

export function isDirty(pack: EditorPack): boolean {
  return pack.history.present !== pack.saved;
}

export { canRedo, canUndo };

/** How long after the last edit its draft is kept, so typing isn't written on every key. */
export const DRAFT_DELAY_MS = 1_000;

function errorOf(error: unknown): EditorError {
  if (error instanceof PermissionDeniedError) return 'denied';
  if (error instanceof PackTooNewError) return 'tooNew';
  if (error instanceof PackParseError || error instanceof ZipFormatError) return 'notPack';
  return 'failed';
}

export function createEditorStore(services: EditorServices): UseBoundStore<StoreApi<EditorState>> {
  const draftTimers = new Map<string, ReturnType<typeof setTimeout>>();

  return create<EditorState>((set, get) => {
    const find = (id: string) => get().packs.find((pack) => pack.id === id);

    const update = (id: string, change: (pack: EditorPack) => Partial<EditorPack>) =>
      set((state) => ({
        packs: state.packs.map((pack) => (pack.id === id ? { ...pack, ...change(pack) } : pack)),
      }));

    /** Keeps the pack's unsaved changes beside its copy, a moment after the last edit. */
    const keepDraft = (id: string) => {
      clearTimeout(draftTimers.get(id));
      draftTimers.set(
        id,
        setTimeout(() => {
          draftTimers.delete(id);
          const pack = find(id);
          if (!pack) return;
          const keeping = isDirty(pack)
            ? pack.copy.saveDraft(serializeXml(pack.history.present))
            : pack.copy.clearDraft();
          void keeping.catch(() => undefined);
        }, DRAFT_DELAY_MS),
      );
    };

    const changeHistory = (
      id: string,
      change: (history: History<XmlDocument>) => History<XmlDocument>,
    ) => {
      update(id, (pack) => ({ history: change(pack.history) }));
      keepDraft(id);
    };

    const addPack = (pack: Omit<EditorPack, 'release'>) =>
      set((state) => ({
        packs: [...state.packs, { ...pack, release: services.sessions.hold(pack.id) }],
        activeId: pack.id,
      }));

    const openOne = async (handle: PackHandle) => {
      for (const pack of get().packs) {
        if (pack.handle && (await pack.handle.isSameEntry(handle))) {
          set({ activeId: pack.id });
          return;
        }
      }
      let copy: WorkingCopy | null = null;
      try {
        copy = await startWorkingCopy(
          await services.storage(),
          await handle.getFile(),
          handle.name,
        );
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
        });
      } catch (error) {
        await copy?.discard().catch(() => undefined);
        set({ error: errorOf(error) });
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

    /** Writes the pack into `handle`, then makes what was written the copy's archive. */
    const writeTo = async (id: string, handle: PackHandle): Promise<boolean> => {
      const pack = find(id);
      if (!pack) return false;
      set({ busy: true });
      try {
        const document = pack.history.present;
        const written = await saveSiq(pack.file, document);
        await services.writePack(handle, written);
        const archive = await pack.copy.replaceArchive(written);
        const reopened = await openSiq(archive);
        update(id, () => ({
          file: { ...reopened, document },
          saved: document,
          handle,
          fileName: handle.name,
        }));
        keepDraft(id);
        return true;
      } catch (error) {
        set({ error: errorOf(error) });
        return false;
      } finally {
        set({ busy: false });
      }
    };

    return {
      packs: [],
      activeId: null,
      drafts: [],
      error: null,
      busy: false,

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
          set({ error: errorOf(error) });
        }
      },

      create: async (details) => {
        try {
          const fileName = `${details.pack}.siq`;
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
          });
          keepDraft(copy.id);
        } catch (error) {
          set({ error: errorOf(error) });
        }
      },

      select: (id) => set({ activeId: id }),

      edit: (id, document) => changeHistory(id, (history) => record(history, document)),
      undo: (id) => changeHistory(id, undo),
      redo: (id) => changeHistory(id, redo),

      save: async (id) => {
        const handle = find(id)?.handle;
        return handle ? writeTo(id, handle) : get().saveAs(id);
      },

      saveAs: async (id) => {
        const pack = find(id);
        if (!pack) return false;
        try {
          const target = await services.pickSaveTarget(pack.fileName);
          if (!target) return false;
          const written = await writeTo(id, target);
          if (written) await services.handles.remember(id, target);
          return written;
        } catch (error) {
          set({ error: errorOf(error) });
          return false;
        }
      },

      close: async (id) => {
        const pack = find(id);
        if (!pack) return;
        clearTimeout(draftTimers.get(id));
        draftTimers.delete(id);
        const remaining = get().packs.filter((each) => each.id !== id);
        const index = get().packs.indexOf(pack);
        set({
          packs: remaining,
          activeId:
            get().activeId === id
              ? (remaining[Math.min(index, remaining.length - 1)]?.id ?? null)
              : get().activeId,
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
          set((state) => ({ drafts: state.drafts.filter((each) => each.id !== id) }));
          addPack({
            id,
            handle: await services.handles.recall(id),
            fileName: offer?.fileName ?? 'pack.siq',
            file,
            history: record(startHistory(file.document), present),
            saved: file.document,
            copy,
          });
        } catch (error) {
          set({ error: errorOf(error) });
        }
      },

      discardDraft: async (id) => {
        set((state) => ({ drafts: state.drafts.filter((each) => each.id !== id) }));
        await (await resumeWorkingCopy(await services.storage(), id))
          .discard()
          .catch(() => undefined);
        await services.handles.forget(id);
      },

      postponeDraft: (id) =>
        set((state) => ({ drafts: state.drafts.filter((each) => each.id !== id) })),

      dismissError: () => set({ error: null }),
    };
  });
}

const browserServices: EditorServices = {
  pickPacks,
  pickSaveTarget,
  writePack,
  storage: () => navigator.storage.getDirectory(),
  handles: handleMemory,
  sessions: sessionLocks,
};

/** The editor's store, on the browser's real files and storage. */
export const useEditor = createEditorStore(browserServices);
