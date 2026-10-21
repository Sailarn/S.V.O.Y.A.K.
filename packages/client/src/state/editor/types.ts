import type {
  ItemPath,
  MediaItemKind,
  NewPackDetails,
  SiqFile,
  XmlDocument,
  XmlElement,
} from '@svoyak/siq/document';
import type { PackHandle } from '@/lib/editor/fileAccess';
import type { HandleMemory } from '@/lib/editor/handleMemory';
import type { History } from '@/lib/editor/history';
import type { NormalizeResult } from '@/lib/editor/normalize';
import type { SessionLocks } from '@/lib/editor/sessionLocks';
import type { Directory, WorkingCopy } from '@/lib/editor/workingCopy';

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
