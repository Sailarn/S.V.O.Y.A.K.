import { checkManifest, MODULE_MANIFEST_FILE } from '@svoyak/protocol';
import { moduleFolder } from '@svoyak/siq';
import { type BundleRead, readBundle } from '@/lib/modules/bundle';
import { mediaUrl } from '@/net/packs';

// A module as a game loads it (D-153): its files out of the pack the room plays, from
// `modules/<id>@<version>/` through the pack's own media route, read and checked as
// «Тест модуля» reads one. Every screen loads it once per pack.

const loaded = new Map<string, Promise<BundleRead>>();

async function bytesOf(packId: string, path: string): Promise<Uint8Array | null> {
  const response = await fetch(mediaUrl(packId, path));
  return response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
}

/** The files the page names — its scripts and styles — and the manifest's assets. */
function namedFiles(html: string, manifest: Uint8Array): string[] {
  const named = [...html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)]
    .map((match) => (match[1] ?? '').replace(/^\.\//, ''))
    .filter((path) => path !== '' && !/^(?:[a-z]+:|\/\/)/i.test(path));
  const checked = checkManifest(new TextDecoder().decode(manifest));
  const assets = checked.ok ? checked.manifest.assets.map((asset) => asset.file) : [];
  return [...new Set([...named, ...assets])];
}

async function load(packId: string, ref: string): Promise<BundleRead> {
  const folder = moduleFolder(ref);
  const [manifest, page] = await Promise.all([
    bytesOf(packId, `${folder}${MODULE_MANIFEST_FILE}`),
    bytesOf(packId, `${folder}index.html`),
  ]);
  const files = new Map<string, Uint8Array>();
  if (manifest) files.set(MODULE_MANIFEST_FILE, manifest);
  if (page) files.set('index.html', page);
  if (manifest && page) {
    const named = namedFiles(new TextDecoder().decode(page), manifest);
    const fetched = await Promise.all(
      named.map(async (path) => [path, await bytesOf(packId, `${folder}${path}`)] as const),
    );
    for (const [path, bytes] of fetched) if (bytes) files.set(path, bytes);
  }
  return readBundle(files);
}

/** The pack's module `ref`, read and checked; the same promise for every ask. */
export function loadPackModule(packId: string, ref: string): Promise<BundleRead> {
  const key = `${packId}/${ref}`;
  const existing = loaded.get(key);
  if (existing) return existing;
  const loading = load(packId, ref);
  loaded.set(key, loading);
  return loading;
}
