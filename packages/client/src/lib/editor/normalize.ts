import {
  type ConvertNeed,
  type DownloadNeed,
  kindOfPath,
  type MediaItemKind,
  mediaPath,
  type NormalizationNeed,
  type ShrinkNeed,
  updateItem,
  withLinkAsFile,
  withRenamedMedia,
  type XmlDocument,
} from '@svoyak/siq/document';
import type { MediaHelper } from '@/lib/editor/mediaHelper';

/** What normalizing reaches out to: the server's helper, the browser's picture shrinking,
 *  and the open pack's files (D-122). */
export interface NormalizeServices {
  helper: MediaHelper;
  /** ffmpeg is on the server. */
  canConvert: boolean;
  shrink(file: Blob, path: string): Promise<ShrunkPicture | null>;
  file(path: string): Promise<Blob | null>;
  /** Puts a file into the pack; the name it goes by, or null when it couldn't. */
  add(kind: MediaItemKind, file: File): Promise<string | null>;
}

/** A picture made smaller, and the extension it now has: a PNG with nothing see-through
 *  comes back as a JPEG. */
export interface ShrunkPicture {
  picture: Blob;
  extension: string;
}

export type StepOutcome = 'done' | 'unchanged' | 'skipped' | 'failed';

export interface NormalizeStep {
  need: NormalizationNeed;
  outcome: StepOutcome;
  /** Why it failed or was skipped; '' otherwise. */
  reason: string;
  /** How much smaller the pack got by this step (negative when bigger: a downloaded link). */
  savedBytes: number;
}

/** A finished run: the one edit to make, files to leave out on saving, and the report. */
export interface NormalizeResult {
  document: XmlDocument;
  removed: string[];
  steps: NormalizeStep[];
}

const TARGET_KINDS: Record<ConvertNeed['to'], MediaItemKind> = {
  mp4: 'video',
  mp3: 'audio',
  png: 'image',
};

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'video/mp4': 'mp4',
  'text/html': 'html',
};

const FALLBACK_EXTENSIONS: Record<MediaItemKind, string> = {
  image: 'jpg',
  audio: 'mp3',
  video: 'mp4',
  html: 'html',
};

/** A downloaded link's name: its address's file name, or `file` with the extension its type
 *  or kind suggests. */
export function fileNameFromUrl(url: string, kind: MediaItemKind, type: string): string {
  let last = '';
  try {
    last = decodeURIComponent(new URL(url).pathname.split('/').at(-1) ?? '');
  } catch {
    // An address that won't parse gets the plain name below.
  }
  const name = last.replace(/[\\/]/g, '_');
  if (/\.[a-z\d]{1,5}$/i.test(name)) return name;
  const extension = EXTENSIONS[type.split(';')[0]?.trim() ?? ''] ?? FALLBACK_EXTENSIONS[kind];
  return `${name || 'file'}.${extension}`;
}

function withExtension(path: string, extension: string): string {
  const name = path.slice(path.indexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return `${dot > 0 ? name.slice(0, dot) : name}.${extension}`;
}

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** One step's change: a new document and files to leave out, or nothing. */
interface Change {
  document: XmlDocument;
  removed: string | null;
  outcome: StepOutcome;
  reason: string;
  savedBytes: number;
}

async function download(
  document: XmlDocument,
  need: DownloadNeed,
  services: NormalizeServices,
  signal: AbortSignal,
): Promise<Change> {
  const bytes = await services.helper.download(need.url, signal);
  const name = await services.add(
    need.mediaKind,
    new File([bytes], fileNameFromUrl(need.url, need.mediaKind, bytes.type)),
  );
  if (name === null) throw new Error('the file could not be added');
  let changed = document;
  for (const place of need.places) {
    changed = updateItem(changed, place, (question) =>
      withLinkAsFile(question, need.url, need.mediaKind, name),
    );
  }
  return { document: changed, removed: null, outcome: 'done', reason: '', savedBytes: -bytes.size };
}

/** A file of the pack and the better one to take its place, under `name`. */
interface Replacement {
  path: string;
  kind: MediaItemKind;
  original: Blob;
  better: Blob;
  name: string;
}

/** A file replaced by a better one: every reference follows, the old is left out. */
async function replaced(
  document: XmlDocument,
  { path, kind, original, better, name }: Replacement,
  services: NormalizeServices,
): Promise<Change> {
  const given = await services.add(kind, new File([better], name));
  if (given === null) throw new Error('the file could not be added');
  const renamed = updateItem(document, [], (root) =>
    withRenamedMedia(root, new Map([[path, mediaPath(kind, given)]])),
  );
  return {
    document: renamed,
    removed: path,
    outcome: 'done',
    reason: '',
    savedBytes: original.size - better.size,
  };
}

async function convert(
  document: XmlDocument,
  need: ConvertNeed,
  services: NormalizeServices,
  signal: AbortSignal,
): Promise<Change> {
  const unchanged = { document, removed: null, reason: '', savedBytes: 0 };
  if (!services.canConvert) return { ...unchanged, outcome: 'skipped', reason: 'ffmpeg' };
  const original = await services.file(need.path);
  if (!original) throw new Error(`no file ${need.path}`);
  const converted = await services.helper.convert(original, need.to, need.ifNeeded, signal);
  if (!converted) return { ...unchanged, outcome: 'unchanged' };
  return replaced(
    document,
    {
      path: need.path,
      kind: TARGET_KINDS[need.to],
      original,
      better: converted,
      name: withExtension(need.path, need.to),
    },
    services,
  );
}

async function shrink(
  document: XmlDocument,
  need: ShrinkNeed,
  services: NormalizeServices,
): Promise<Change> {
  const original = await services.file(need.path);
  if (!original) throw new Error(`no file ${need.path}`);
  const shrunk = await services.shrink(original, need.path);
  const kind = kindOfPath(need.path) ?? 'image';
  if (!shrunk) return { document, removed: null, outcome: 'unchanged', reason: '', savedBytes: 0 };
  return replaced(
    document,
    {
      path: need.path,
      kind,
      original,
      better: shrunk.picture,
      name: withExtension(need.path, shrunk.extension),
    },
    services,
  );
}

function stepFor(
  document: XmlDocument,
  need: NormalizationNeed,
  services: NormalizeServices,
  signal: AbortSignal,
): Promise<Change> {
  if (need.kind === 'download') return download(document, need, services, signal);
  if (need.kind === 'convert') return convert(document, need, services, signal);
  return shrink(document, need, services);
}

/** Normalizes a pack need by need (D-112, D-122). A failure is reported and the rest goes on;
 *  the whole result is one edit for the caller to make. Null when cancelled: nothing
 *  changes, and files added on the way are simply never saved (D-120). */
export async function runNormalize(
  document: XmlDocument,
  needs: readonly NormalizationNeed[],
  services: NormalizeServices,
  progress: (done: number, total: number) => void,
  signal: AbortSignal,
): Promise<NormalizeResult | null> {
  let current = document;
  const removed: string[] = [];
  const steps: NormalizeStep[] = [];
  progress(0, needs.length);
  for (const need of needs) {
    if (signal.aborted) return null;
    try {
      const change = await stepFor(current, need, services, signal);
      current = change.document;
      if (change.removed) removed.push(change.removed);
      steps.push({
        need,
        outcome: change.outcome,
        reason: change.reason,
        savedBytes: change.savedBytes,
      });
    } catch (error) {
      if (signal.aborted) return null;
      steps.push({ need, outcome: 'failed', reason: reasonOf(error), savedBytes: 0 });
    }
    progress(steps.length, needs.length);
  }
  return signal.aborted ? null : { document: current, removed, steps };
}
