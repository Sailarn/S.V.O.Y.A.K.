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
import type { NormalizeServices, StepOutcome } from '@/lib/editor/normalize';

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
function fileNameFromUrl(url: string, kind: MediaItemKind, type: string): string {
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

/** One step's change: a new document and files to leave out, or nothing. */
export interface Change {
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

export function stepFor(
  document: XmlDocument,
  need: NormalizationNeed,
  services: NormalizeServices,
  signal: AbortSignal,
): Promise<Change> {
  if (need.kind === 'download') return download(document, need, services, signal);
  if (need.kind === 'convert') return convert(document, need, services, signal);
  return shrink(document, need, services);
}
