/** The parts of a stored file the working copy uses; OPFS's file handles have them. */
export interface StoredFile {
  getFile(): Promise<File>;
  createWritable(): Promise<{ write(data: Blob | string): Promise<void>; close(): Promise<void> }>;
}

/** The parts of a folder the working copy uses; OPFS's directory handles have them. */
export interface Directory {
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<Directory>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<StoredFile>;
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>;
}

/** One working copy, as the index lists it. */
export interface CopyRecord {
  id: string;
  /** The file it was opened from, for the tab and for recovery. */
  fileName: string;
  /** Its archive's file name inside its folder. */
  archive: string;
  /** When unsaved changes were last kept; null with none. */
  draftSavedAt: number | null;
  /** Files added since the last save, by their path in the pack (D-120). */
  added?: string[];
}

/** An open pack's copy in private storage (D-112). */
export interface WorkingCopy {
  readonly id: string;
  archive(): Promise<File>;
  /** Makes `pack` the copy's archive, and hands it back to read from. */
  replaceArchive(pack: Blob): Promise<File>;
  saveDraft(xml: string): Promise<void>;
  /** Keeps a file added to the pack until it is saved into the archive. */
  addFile(path: string, file: Blob): Promise<void>;
  addedFiles(): Promise<Map<string, Blob>>;
  clearAddedFiles(): Promise<void>;
  readDraft(): Promise<string | null>;
  clearDraft(): Promise<void>;
  discard(): Promise<void>;
}

const EDITOR_FOLDER = 'editor';
const INDEX_FILE = 'index.json';
const DRAFT_FILE = 'draft.xml';
const FIRST_ARCHIVE = 'pack-1.siq';
const ADDED_FOLDER = 'added';

/** Index changes run one at a time: two packs keeping drafts at once would otherwise read
 *  the same index and one would lose its line. */
let indexQueue: Promise<unknown> = Promise.resolve();

function serially<T>(task: () => Promise<T>): Promise<T> {
  const run = indexQueue.then(task, task);
  indexQueue = run.catch(() => undefined);
  return run;
}

async function writeData(folder: Directory, name: string, data: Blob | string): Promise<void> {
  const writable = await (await folder.getFileHandle(name, { create: true })).createWritable();
  await writable.write(data);
  await writable.close();
}

async function readText(folder: Directory, name: string): Promise<string | null> {
  try {
    return await (await (await folder.getFileHandle(name)).getFile()).text();
  } catch {
    return null;
  }
}

async function removeQuietly(folder: Directory, name: string, recursive = false): Promise<void> {
  try {
    await folder.removeEntry(name, { recursive });
  } catch {
    // Already gone is what was wanted.
  }
}

function isRecord(value: unknown): value is CopyRecord {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    typeof record.fileName === 'string' &&
    typeof record.archive === 'string' &&
    (typeof record.draftSavedAt === 'number' || record.draftSavedAt === null)
  );
}

async function readIndex(folder: Directory): Promise<CopyRecord[]> {
  try {
    const parsed: unknown = JSON.parse((await readText(folder, INDEX_FILE)) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isRecord) : [];
  } catch {
    return [];
  }
}

function updateIndex(
  folder: Directory,
  change: (records: CopyRecord[]) => CopyRecord[],
): Promise<void> {
  return serially(async () =>
    writeData(folder, INDEX_FILE, JSON.stringify(change(await readIndex(folder)))),
  );
}

function updateRecord(folder: Directory, id: string, patch: Partial<CopyRecord>): Promise<void> {
  return updateIndex(folder, (records) =>
    records.map((record) => (record.id === id ? { ...record, ...patch } : record)),
  );
}

function editorFolder(root: Directory): Promise<Directory> {
  return root.getDirectoryHandle(EDITOR_FOLDER, { create: true });
}

/** `pack-3.siq` after `pack-2.siq`. */
function nextArchive(current: string): string {
  const number = Number(/(\d+)/.exec(current)?.[1] ?? 0);
  return `pack-${number + 1}.siq`;
}

function copyIn(folder: Directory, own: Directory, id: string): WorkingCopy {
  const record = async () => {
    const found = (await readIndex(folder)).find((each) => each.id === id);
    if (!found) throw new Error(`Working copy ${id} is not in the index.`);
    return found;
  };

  return {
    id,
    archive: async () => (await own.getFileHandle((await record()).archive)).getFile(),
    replaceArchive: async (pack) => {
      const previous = (await record()).archive;
      const next = nextArchive(previous);
      await writeData(own, next, pack);
      await updateRecord(folder, id, { archive: next });
      // Only now: `pack` may be slices of the previous archive, read while writing.
      await removeQuietly(own, previous);
      return (await own.getFileHandle(next)).getFile();
    },
    saveDraft: async (xml) => {
      await writeData(own, DRAFT_FILE, xml);
      await updateRecord(folder, id, { draftSavedAt: Date.now() });
    },
    readDraft: () => readText(own, DRAFT_FILE),
    addFile: async (path, file) => {
      const added = await own.getDirectoryHandle(ADDED_FOLDER, { create: true });
      await writeData(added, encodeURIComponent(path), file);
      const known = (await record()).added ?? [];
      if (!known.includes(path)) await updateRecord(folder, id, { added: [...known, path] });
    },
    addedFiles: async () => {
      const paths = (await record()).added ?? [];
      if (paths.length === 0) return new Map();
      const added = await own.getDirectoryHandle(ADDED_FOLDER);
      const files = await Promise.all(
        paths.map(async (path) => {
          const stored = await added.getFileHandle(encodeURIComponent(path));
          return [path, await stored.getFile()] as const;
        }),
      );
      return new Map(files);
    },
    clearAddedFiles: async () => {
      await removeQuietly(own, ADDED_FOLDER, true);
      await updateRecord(folder, id, { added: [] });
    },
    clearDraft: async () => {
      await removeQuietly(own, DRAFT_FILE);
      await updateRecord(folder, id, { draftSavedAt: null });
    },
    discard: async () => {
      await removeQuietly(folder, id, true);
      await updateIndex(folder, (records) => records.filter((each) => each.id !== id));
    },
  };
}

/** Copies a pack into private storage and starts keeping it. */
export async function startWorkingCopy(
  root: Directory,
  pack: Blob,
  fileName: string,
): Promise<WorkingCopy> {
  const folder = await editorFolder(root);
  const id = crypto.randomUUID();
  const own = await folder.getDirectoryHandle(id, { create: true });
  await writeData(own, FIRST_ARCHIVE, pack);
  await updateIndex(folder, (records) => [
    ...records,
    { id, fileName, archive: FIRST_ARCHIVE, draftSavedAt: null },
  ]);
  return copyIn(folder, own, id);
}

/** A working copy kept from before: a crashed session, or another browser tab's. */
export async function resumeWorkingCopy(root: Directory, id: string): Promise<WorkingCopy> {
  const folder = await editorFolder(root);
  return copyIn(folder, await folder.getDirectoryHandle(id), id);
}

/** Every working copy in private storage. */
export async function listCopies(root: Directory): Promise<CopyRecord[]> {
  return readIndex(await editorFolder(root));
}
