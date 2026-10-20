import { moduleFolder, normaliseName, parseModuleRef } from '@svoyak/siq';
import {
  CONTENT_ENTRY,
  type ItemPath,
  insertItem,
  itemAt,
  kindOfPath,
  landingIndex,
  type MediaItemKind,
  manifestOf,
  mediaPath,
  modulesUsed,
  type NewPackDetails,
  newPack,
  openSiq,
  type PackFile,
  PackParseError,
  PackTooNewError,
  parseXml,
  pathOfEntry,
  readZipEntry,
  relocateItem,
  removeItem,
  type SiqFile,
  saveSiq,
  serializeXml,
  usedMedia,
  usedMediaIn,
  withManifest,
  withoutModuleCells,
  withRenamedMedia,
  writeZip,
  type XmlDocument,
  type XmlElement,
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
import { freeName, mediaType, sha256Hex } from '@/lib/editor/media';
import type { NormalizeResult } from '@/lib/editor/normalize';
import { pasteTarget } from '@/lib/editor/placement';
import { type SessionLocks, sessionLocks } from '@/lib/editor/sessionLocks';
import {
  type Directory,
  listCopies,
  resumeWorkingCopy,
  startWorkingCopy,
  type WorkingCopy,
} from '@/lib/editor/workingCopy';
import { type BundleRead, moduleFiles, readBundle } from '@/lib/modules/bundle';

/** Everything the store reaches outside itself for — the browser's, or a test's fakes. */
export interface EditorServices {
  pickPacks(): Promise<PackHandle[]>;
  pickSaveTarget(suggestedName: string): Promise<PackHandle | null>;
  writePack(handle: PackHandle, pack: Blob): Promise<void>;
  storage(): Promise<Directory>;
  handles: HandleMemory;
  sessions: SessionLocks;
}

/** A file added to a pack since its last save, and its SIGame hash (D-120). */
export interface AddedFile {
  file: Blob;
  hash: string;
}

/** The files a working copy kept from before, with their hashes. */
async function addedWithHashes(copy: WorkingCopy): Promise<Map<string, AddedFile>> {
  const kept = await copy.addedFiles();
  const hashed = await Promise.all(
    [...kept].map(async ([path, file]) => [path, { file, hash: await sha256Hex(file) }] as const),
  );
  return new Map(hashed);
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
  /** Files added since the last save, by their path in the pack; not part of undo. */
  added: ReadonlyMap<string, AddedFile>;
  /** Files marked to be left out of the next save, by their path (D-121). */
  removed: ReadonlySet<string>;
  /** The selected round, theme or question; `[]` is the pack. */
  selected: ItemPath | null;
  /** Counts the asks to bring the selection into view: the tree opens down to it. */
  reveal: number;
  /** Rounds folded to their title in the tiles, by index; kept while the pack is open, so a
   *  drag that passes through another tab finds them as left (D-127). */
  collapsedRounds: ReadonlySet<number>;
  release: () => void;
}

/** Unsaved changes a closed editor left behind (D-112). */
export interface DraftOffer {
  id: string;
  fileName: string;
  savedAt: number;
}

export type EditorError = 'notPack' | 'tooNew' | 'denied' | 'failed';

/** A round, theme or question copied or dragged: the piece and the files it uses, so it can
 *  land in another pack with its media (D-121). */
export interface Piece {
  /** 1 a round, 2 a theme, 3 a question. */
  depth: number;
  item: XmlElement;
  files: ReadonlyMap<string, Blob>;
}

export interface EditorState {
  packs: EditorPack[];
  activeId: string | null;
  drafts: DraftOffer[];
  error: EditorError | null;
  busy: boolean;
  clipboard: Piece | null;
  /** Finds what a closed editor left: offers its drafts, clears the rest. */
  start(): Promise<void>;
  open(): Promise<void>;
  /** A new pack in SIGame's standard shape, in a tab of its own, with no file yet. */
  create(details: NewPackDetails): Promise<void>;
  select(id: string): void;
  /** Moves a pack's tab to `index`, where another tab stood: Chrome's tab dragging. */
  moveTab(id: string, index: number): void;
  edit(id: string, document: XmlDocument): void;
  /** Puts a file into the pack's folder for its kind and gives the name to use: the same
   *  bytes already there are that file, a taken name gets a number (D-120). Null when it
   *  couldn't be added. */
  addMedia(id: string, kind: MediaItemKind, file: File): Promise<string | null>;
  /** Puts a module's files into the pack under `modules/<id>@<version>/` (D-153) once it
   *  passes the checks: its reference, or what is wrong with it. */
  addModule(
    id: string,
    files: Map<string, Uint8Array>,
  ): Promise<{ ok: true; ref: string } | { ok: false; problems: string[] }>;
  selectItem(id: string, path: ItemPath | null): void;
  /** Selects an item and opens the tree down to it: a warning's or a search's jump. */
  revealItem(id: string, path: ItemPath): void;
  /** Folds a round in the tiles, or opens it again. */
  toggleRound(id: string, round: number): void;
  copy(id: string): Promise<void>;
  /** Puts the clipboard's piece where the selection says; nothing when it has no place. */
  paste(id: string): Promise<void>;
  /** A piece dropped on another pack: it lands after `target`, and leaves its own pack. */
  moveTo(fromId: string, path: ItemPath, toId: string, target: ItemPath | null): Promise<void>;
  /** Marks the files nothing uses, for the next save to leave out. */
  removeUnusedFiles(id: string): void;
  /** Marks one file for the next save to leave out — only if nothing uses it (D-121). */
  removeFile(id: string, path: string): void;
  /** A normalizing run's result as one edit, its replaced files marked for removal (D-122). */
  applyNormalized(id: string, result: NormalizeResult): void;
  undo(id: string): void;
  redo(id: string): void;
  save(id: string): Promise<boolean>;
  saveAs(id: string): Promise<boolean>;
  /** Writes a copy of the pack as a plain `.siq`, its module cells and modules left out
   *  (D-153); the pack itself stays as it is. */
  exportSiq(id: string): Promise<boolean>;
  close(id: string): Promise<void>;
  restore(id: string): Promise<void>;
  discardDraft(id: string): Promise<void>;
  /** Asks again next time instead of now. */
  postponeDraft(id: string): void;
  dismissError(): void;
}

function withoutRound(rounds: ReadonlySet<number>, round: number | undefined): ReadonlySet<number> {
  if (round === undefined || !rounds.has(round)) return rounds;
  return new Set([...rounds].filter((each) => each !== round));
}

export function isDirty(pack: EditorPack): boolean {
  return pack.history.present !== pack.saved || pack.removed.size > 0;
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
function unusedOf(document: XmlDocument, paths: Iterable<string>): string[] {
  const used = new Set([...usedMedia(document)].map(normaliseName));
  return [...paths].filter((path) => !used.has(normaliseName(path)));
}

export { canRedo, canUndo };

/** How long after the last edit its draft is kept, so typing isn't written on every key. */
export const DRAFT_DELAY_MS = 1_000;

/** Where a pack keeps its media; anything else in the archive is SIGame's own. */
const MEDIA_FOLDER = /^(Images|Audio|Video|Html)\//;

/** The file name with another extension: `pack.siq` → `pack.svo`. */
function withExtension(fileName: string, extension: '.siq' | '.svo'): string {
  return `${fileName.replace(/\.(siq|svo)$/i, '')}${extension}`;
}

/** Every file path the pack holds: saved in its archive or added since. */
function packPaths(pack: EditorPack): string[] {
  return [
    ...new Set([
      ...pack.file.entries.map((entry) => pathOfEntry(entry.name)),
      ...pack.added.keys(),
    ]),
  ];
}

/** Every module the pack holds, by `<id>@<version>`: saved in its archive or added since. */
export function packModules(pack: EditorPack): string[] {
  const refs = packPaths(pack).flatMap((path) => {
    const match = /^modules\/([^/]+)\//.exec(path);
    return match?.[1] && parseModuleRef(match[1]) ? [match[1]] : [];
  });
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
function keptOnSave(document: XmlDocument): (path: string) => boolean {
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
  const paths = [
    ...pack.file.entries.map((entry) => pathOfEntry(entry.name)),
    ...pack.added.keys(),
  ];
  return [
    ...new Set(
      paths.filter((path) => path.startsWith(folder)).map((path) => path.slice(folder.length)),
    ),
  ];
}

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
  const wanted = file.name.replace(/[\\/]/g, '_') || 'file';
  if (names.has(wanted)) {
    const existing = await mediaFile(pack, mediaPath(kind, wanted));
    if (existing && (await sha256Hex(existing)) === hash) return { name: wanted, known: true };
  }
  return { name: freeName(wanted, names), known: false };
}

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

    const addPack = (
      pack: Omit<EditorPack, 'release' | 'removed' | 'selected' | 'reveal' | 'collapsedRounds'>,
    ) =>
      set((state) => ({
        packs: [
          ...state.packs,
          {
            ...pack,
            removed: new Set(),
            selected: null,
            reveal: 0,
            collapsedRounds: new Set(),
            release: services.sessions.hold(pack.id),
          },
        ],
        activeId: pack.id,
      }));

    /** A piece dragged inside its own pack: one edit, no files to carry (D-125). */
    const moveWithin = (pack: EditorPack, path: ItemPath, target: ItemPath | null) => {
      const document = pack.history.present;
      const place = pasteTarget(document, path.length, target);
      if (!place) return;
      const moved = relocateItem(document, path, place.parent, place.index);
      if (moved === document) return;
      get().edit(pack.id, moved);
      get().revealItem(pack.id, [...place.parent, landingIndex(path, place.parent, place.index)]);
    };

    /** The piece at `path`, with the files it uses. */
    const pieceOf = async (pack: EditorPack, path: ItemPath): Promise<Piece | null> => {
      const item = itemAt(pack.history.present, path);
      if (!item || path.length === 0) return null;
      const files = new Map<string, Blob>();
      for (const file of usedMediaIn(item)) {
        const bytes = await mediaFile(pack, file);
        if (bytes) files.set(file, bytes);
      }
      return { depth: path.length, item, files };
    };

    /** Lands a piece in a pack where `at` says, its files added the usual way and its
     *  references following any new name. False when it has no place there. */
    const placeInto = async (id: string, piece: Piece, at: ItemPath | null): Promise<boolean> => {
      const target = find(id);
      const place = target && pasteTarget(target.history.present, piece.depth, at);
      if (!place) return false;
      const renames = new Map<string, string>();
      for (const [path, bytes] of piece.files) {
        const kind = kindOfPath(path);
        if (!kind) continue;
        const name = path.slice(path.indexOf('/') + 1);
        const given = await get().addMedia(id, kind, new File([bytes], name));
        if (given === null) return false;
        if (mediaPath(kind, given) !== path) renames.set(path, mediaPath(kind, given));
      }
      const current = find(id);
      if (!current) return false;
      const item = withRenamedMedia(structuredClone(piece.item), renames);
      get().edit(id, insertItem(current.history.present, place.parent, place.index, item));
      get().revealItem(id, [...place.parent, place.index]);
      return true;
    };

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
          added: new Map(),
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
        const kept = keptOnSave(document);
        const added = [...pack.added].filter(([path]) => kept(path));
        // A file marked for removal but used again since is kept.
        const removed = new Set(unusedOf(document, pack.removed));
        const listed = await withListedFiles(pack, document, added, removed);
        const written = await saveSiq(
          pack.file,
          listed,
          new Map(added.map(([path, file]) => [path, file.file])),
          removed,
        );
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
      clipboard: null,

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
            added: new Map(),
          });
          keepDraft(copy.id);
        } catch (error) {
          set({ error: errorOf(error) });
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

      selectItem: (id, path) => update(id, () => ({ selected: path })),

      revealItem: (id, path) =>
        update(id, (pack) => ({
          selected: path,
          reveal: pack.reveal + 1,
          collapsedRounds: withoutRound(pack.collapsedRounds, path[0]),
        })),

      toggleRound: (id, round) =>
        update(id, (pack) => ({
          collapsedRounds: pack.collapsedRounds.has(round)
            ? withoutRound(pack.collapsedRounds, round)
            : new Set([...pack.collapsedRounds, round]),
        })),

      copy: async (id) => {
        const pack = find(id);
        const path = pack?.selected;
        if (!pack || !path) return;
        const piece = await pieceOf(pack, path);
        if (piece) set({ clipboard: piece });
      },

      paste: async (id) => {
        const piece = get().clipboard;
        if (piece) await placeInto(id, piece, find(id)?.selected ?? null);
      },

      moveTo: async (fromId, path, toId, target) => {
        const source = find(fromId);
        if (!source) return;
        if (fromId === toId) {
          moveWithin(source, path, target);
          return;
        }
        const piece = await pieceOf(source, path);
        if (!piece || !(await placeInto(toId, piece, target))) return;
        const current = find(fromId);
        if (current) get().edit(fromId, removeItem(current.history.present, path));
      },

      removeUnusedFiles: (id) => {
        const pack = find(id);
        if (!pack) return;
        const media = pack.file.entries
          .map((entry) => pathOfEntry(entry.name))
          .filter((path) => MEDIA_FOLDER.test(path));
        update(id, () => ({ removed: new Set(unusedOf(pack.history.present, media)) }));
      },

      applyNormalized: (id, result) => {
        get().edit(id, result.document);
        // A save keeps any of these something still uses (D-121).
        update(id, (pack) => ({ removed: new Set([...pack.removed, ...result.removed]) }));
      },

      removeFile: (id, path) => {
        const pack = find(id);
        if (!pack || unusedOf(pack.history.present, [path]).length === 0) return;
        update(id, (current) => ({ removed: new Set(current.removed).add(path) }));
      },

      edit: (id, document) => changeHistory(id, (history) => record(history, document)),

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
          set({ error: errorOf(error) });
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
          set({ error: errorOf(error) });
          return { ok: false, problems: [] };
        }
      },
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
          const target = await services.pickSaveTarget(
            withExtension(
              pack.fileName,
              modulesUsed(pack.history.present).length > 0 ? '.svo' : '.siq',
            ),
          );
          if (!target) return false;
          const written = await writeTo(id, target);
          if (written) await services.handles.remember(id, target);
          return written;
        } catch (error) {
          set({ error: errorOf(error) });
          return false;
        }
      },

      exportSiq: async (id) => {
        const pack = find(id);
        if (!pack) return false;
        try {
          const target = await services.pickSaveTarget(withExtension(pack.fileName, '.siq'));
          if (!target) return false;
          set({ busy: true });
          const document = withoutModuleCells(pack.history.present);
          const kept = keptOnSave(document);
          const added = [...pack.added].filter(([path]) => kept(path));
          const modules = pack.file.entries
            .map((entry) => pathOfEntry(entry.name))
            .filter((path) => path.startsWith('modules/'));
          const removed = new Set([...unusedOf(document, pack.removed), ...modules]);
          const listed = await withListedFiles(pack, document, added, removed);
          const written = await saveSiq(
            pack.file,
            listed,
            new Map(added.map(([path, file]) => [path, file.file])),
            removed,
          );
          await services.writePack(target, written);
          return true;
        } catch (error) {
          set({ error: errorOf(error) });
          return false;
        } finally {
          set({ busy: false });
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
            added: await addedWithHashes(copy),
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
