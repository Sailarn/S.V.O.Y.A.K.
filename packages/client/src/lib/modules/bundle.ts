import {
  checkManifest,
  MODULE_MANIFEST_FILE,
  MODULE_MAX_BYTES,
  type ModuleManifest,
} from '@svoyak/protocol';
import { strFromU8, unzipSync } from 'fflate';

// A module as the author brings it back from the chat (docs/03-modules.md §9): a folder, or a
// `.zip` of one. Read into what the frame needs — its manifest, its page, its code inline, its
// assets as `data:` URLs — and checked on the way, every problem told as an instruction.

export interface ModuleBundle {
  manifest: ModuleManifest;
  html: string;
  /** Scripts and styles by their path in the bundle. */
  code: Record<string, string>;
  /** Assets by their name in the manifest, as URLs the frame may load. */
  assets: Record<string, string>;
  /** `screenshot.png` at its top, as a URL: how the module looks, for the editor's summary. */
  screenshot?: string;
}

export type BundleRead = { ok: true; bundle: ModuleBundle } | { ok: false; problems: string[] };

const CODE = /\.(js|css)$/i;
/** A module's picture of itself, if it has one: the editor shows it with the cell. */
const SCREENSHOT = 'screenshot.png';
const MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  mp4: 'video/mp4',
  webm: 'video/webm',
};

/** The files' paths with the folder they came in taken off: `speed-round/play.js` → `play.js`. */
function relative(files: Map<string, Uint8Array>): Map<string, Uint8Array> {
  const paths = [...files.keys()];
  const first = paths[0]?.split('/')[0];
  const shared = first && paths.every((path) => path.startsWith(`${first}/`)) ? `${first}/` : '';
  return new Map([...files].map(([path, bytes]) => [path.slice(shared.length), bytes] as const));
}

function dataUrl(path: string, bytes: Uint8Array): string {
  const type = MIME[path.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:${type};base64,${btoa(binary)}`;
}

/** Hidden files and folders are never the module's: a module's folder is often its own git
 *  repository (`.git`, `.github`), and a Mac leaves `.DS_Store` everywhere. */
function withoutHidden(files: Map<string, Uint8Array>): Map<string, Uint8Array> {
  return new Map(
    [...files].filter(([path]) => !path.split('/').some((part) => part.startsWith('.'))),
  );
}

/** A module's own files, by their path inside it: hidden ones left out, the folder they were
 *  brought in taken off. */
export function moduleFiles(raw: Map<string, Uint8Array>): Map<string, Uint8Array> {
  return relative(withoutHidden(raw));
}

/** Reads a module from its files, by path, and checks it (§9). */
export function readBundle(raw: Map<string, Uint8Array>): BundleRead {
  const files = moduleFiles(raw);
  const size = [...files.values()].reduce((total, bytes) => total + bytes.length, 0);
  const problems: string[] = [];
  if (size > MODULE_MAX_BYTES) {
    const megabytes = Math.ceil(size / 1024 / 1024);
    problems.push(
      `The module is ${megabytes} MB; a module may be at most ${MODULE_MAX_BYTES / 1024 / 1024} MB, its media included. Make its images and clips smaller, or fewer.`,
    );
  }

  const manifestBytes = files.get(MODULE_MANIFEST_FILE);
  const htmlBytes = files.get('index.html');
  if (!manifestBytes)
    problems.push('There is no module.json at the top of the module. Add one, as the spec shows.');
  if (!htmlBytes)
    problems.push(
      'There is no index.html at the top of the module. Add one: the page every role draws.',
    );
  if (!manifestBytes || !htmlBytes) return { ok: false, problems };

  const manifest = checkManifest(strFromU8(manifestBytes));
  if (!manifest.ok) return { ok: false, problems: [...problems, ...manifest.problems] };

  const html = strFromU8(htmlBytes);
  const code: Record<string, string> = {};
  for (const [path, bytes] of files) if (CODE.test(path)) code[path] = strFromU8(bytes);

  const named = [...html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)].map(
    (match) => match[1] ?? '',
  );
  for (const path of named) {
    if (/^(?:[a-z]+:|\/\/)/i.test(path)) {
      problems.push(
        `index.html loads "${path}" from outside the module. Nothing outside it can load: put the file inside the module and name it by its path.`,
      );
    } else if (CODE.test(path) && code[path.replace(/^\.\//, '')] === undefined) {
      problems.push(
        `index.html names "${path}", which is not in the module. Add the file, or remove the line.`,
      );
    }
  }

  const assets: Record<string, string> = {};
  for (const asset of manifest.manifest.assets) {
    const bytes = files.get(asset.file);
    if (bytes) assets[asset.name] = dataUrl(asset.file, bytes);
    else
      problems.push(
        `module.json lists the asset "${asset.name}" at "${asset.file}", which is not in the module. Add the file, or remove it from "assets".`,
      );
  }

  if (problems.length > 0) return { ok: false, problems };
  const screenshot = files.get(SCREENSHOT);
  return {
    ok: true,
    bundle: {
      manifest: manifest.manifest,
      html,
      code,
      assets,
      ...(screenshot ? { screenshot: dataUrl(SCREENSHOT, screenshot) } : {}),
    },
  };
}

/** The files of a picked folder (`webkitRelativePath`) or a `.zip`, by path. */
export async function bundleFiles(dropped: File[]): Promise<Map<string, Uint8Array>> {
  const [only] = dropped;
  if (dropped.length === 1 && only?.name.toLowerCase().endsWith('.zip')) {
    const entries = unzipSync(new Uint8Array(await only.arrayBuffer()));
    return new Map(Object.entries(entries).filter(([path]) => !path.endsWith('/')));
  }
  const files = await Promise.all(
    dropped.map(
      async (file) =>
        [file.webkitRelativePath || file.name, new Uint8Array(await file.arrayBuffer())] as const,
    ),
  );
  return new Map(files);
}

const isFileEntry = (entry: FileSystemEntry): entry is FileSystemFileEntry => entry.isFile;
const isDirectoryEntry = (entry: FileSystemEntry): entry is FileSystemDirectoryEntry =>
  entry.isDirectory;

const fileOf = (entry: FileSystemFileEntry) =>
  new Promise<File>((resolve, reject) => entry.file(resolve, reject));

/** One batch of a folder's entries; an empty batch means the folder has been read through. */
const nextEntries = (reader: FileSystemDirectoryReader) =>
  new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));

/** Every file under a dropped entry, by its path from the drop. */
async function entryFiles(entry: FileSystemEntry): Promise<[string, Uint8Array][]> {
  if (isFileEntry(entry)) {
    const file = await fileOf(entry);
    return [[entry.fullPath.replace(/^\//, ''), new Uint8Array(await file.arrayBuffer())]];
  }
  if (!isDirectoryEntry(entry)) return [];
  const reader = entry.createReader();
  const children: FileSystemEntry[] = [];
  for (let batch = await nextEntries(reader); batch.length > 0; batch = await nextEntries(reader)) {
    children.push(...batch);
  }
  return (await Promise.all(children.map(entryFiles))).flat();
}

/** The files of what was dragged onto the page — a module's folder, or a `.zip` of one — by
 *  path. The entries are taken from the drop while it lasts (`webkitGetAsEntry`). */
export async function droppedFiles(entries: FileSystemEntry[]): Promise<Map<string, Uint8Array>> {
  const [only] = entries;
  if (entries.length === 1 && only && isFileEntry(only) && /\.zip$/i.test(only.name)) {
    return bundleFiles([await fileOf(only)]);
  }
  return new Map((await Promise.all(entries.map(entryFiles))).flat());
}
