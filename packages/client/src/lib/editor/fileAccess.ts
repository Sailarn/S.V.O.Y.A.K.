/** Chrome's access to files on disk (D-109): pick packs to open, pick where to save,
 *  write. Only Chromium browsers have it; elsewhere the editor says so. */

import { PACK_EXTENSIONS, PACK_FILE_EXTENSIONS } from '@/lib/packExtensions';

/** The parts of a file handle the editor uses. Chrome's `FileSystemFileHandle` has them;
 *  the two permission calls are Chrome's own and not in TypeScript's DOM types. */
export interface PackHandle extends FileSystemHandle {
  getFile(): Promise<File>;
  createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void> }>;
  queryPermission?(descriptor: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission?(descriptor: { mode: 'readwrite' }): Promise<PermissionState>;
}

interface PickerType {
  description: string;
  accept: Record<string, string[]>;
}

declare global {
  interface Window {
    showOpenFilePicker?(options: {
      multiple?: boolean;
      types?: PickerType[];
    }): Promise<FileSystemFileHandle[]>;
    showSaveFilePicker?(options: {
      suggestedName?: string;
      types?: PickerType[];
    }): Promise<FileSystemFileHandle>;
  }
}

/** The type a pack's zip is offered under. */
const PACK_MIME = 'application/x-zip-compressed';

const SIQ_TYPE: PickerType = {
  description: 'SIGame pack',
  accept: { [PACK_MIME]: [PACK_EXTENSIONS.siq] },
};
/** S.V.O.Y.A.K's own pack: a `.siq` that carries modules (D-153). */
const SVO_TYPE: PickerType = {
  description: 'S.V.O.Y.A.K pack',
  accept: { [PACK_MIME]: [PACK_EXTENSIONS.svo] },
};
const PACK_TYPES: PickerType[] = [
  { description: 'Pack', accept: { [PACK_MIME]: PACK_FILE_EXTENSIONS } },
];

export class PermissionDeniedError extends Error {}

/** Whether this browser can open and save files on disk, and keep a working copy. */
export function canEditFiles(): boolean {
  return (
    typeof window.showOpenFilePicker === 'function' &&
    typeof window.showSaveFilePicker === 'function' &&
    typeof navigator.storage?.getDirectory === 'function'
  );
}

/** Closing a picker without choosing is not an error; anything else is. */
function cancelled(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

/** The packs the person picked; none when they closed the picker. */
export async function pickPacks(): Promise<PackHandle[]> {
  try {
    return (await window.showOpenFilePicker?.({ multiple: true, types: PACK_TYPES })) ?? [];
  } catch (error) {
    if (cancelled(error)) return [];
    throw error;
  }
}

/** Where the person wants a pack saved, as the kind its suggested name ends in; null when
 *  they closed the picker. */
export async function pickSaveTarget(suggestedName: string): Promise<PackHandle | null> {
  const types = [/\.svo$/i.test(suggestedName) ? SVO_TYPE : SIQ_TYPE];
  try {
    return (await window.showSaveFilePicker?.({ suggestedName, types })) ?? null;
  } catch (error) {
    if (cancelled(error)) return null;
    throw error;
  }
}

const READ_WRITE = { mode: 'readwrite' } as const;

/** Writes a pack over the file, asking for permission first if Chrome hasn't got it. Chrome
 *  writes a temporary file and swaps it in on close, so a failed write leaves the old pack
 *  whole (D-109). */
export async function writePack(handle: PackHandle, pack: Blob): Promise<void> {
  const permission = (await handle.queryPermission?.(READ_WRITE)) ?? 'granted';
  if (permission !== 'granted' && (await handle.requestPermission?.(READ_WRITE)) !== 'granted') {
    throw new PermissionDeniedError('No permission to write the file.');
  }
  const writable = await handle.createWritable();
  await writable.write(pack);
  await writable.close();
}
