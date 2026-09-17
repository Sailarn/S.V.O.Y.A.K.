import { PACKS_PATH } from '@svoyak/protocol';
import { type ContentItem, folderFor, type Pack } from '@svoyak/siq';

/** A file inside a stored pack. The path is content-addressed and immutable, so the
 *  browser may cache it forever. */
export function mediaUrl(packId: string, entry: string): string {
  const path = entry
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  return `${PACKS_PATH}/${packId}/media/${path}`;
}

/** Where a content item's own file lives inside the pack — the reference itself never
 *  names the folder, only the item's own kind decides it. Null for text, and for a link
 *  that was never pulled into the pack. */
export function packEntryOf(item: ContentItem): string | null {
  if (item.source !== 'pack' || item.kind === 'text') return null;
  return `${folderFor(item.kind)}/${item.value}`;
}

export async function fetchPack(packId: string): Promise<Pack> {
  const response = await fetch(`${PACKS_PATH}/${packId}`);
  if (!response.ok) throw new Error(String(response.status));
  return (await response.json()) as Pack;
}
