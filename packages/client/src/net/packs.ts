import { PACKS_PATH } from '@svoyak/protocol';
import type { Pack } from '@svoyak/siq';

/** A file inside a stored pack. The path is content-addressed and immutable, so the
 *  browser may cache it forever. */
export function mediaUrl(packId: string, entry: string): string {
  const path = entry
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  return `${PACKS_PATH}/${packId}/media/${path}`;
}

export async function fetchPack(packId: string): Promise<Pack> {
  const response = await fetch(`${PACKS_PATH}/${packId}`);
  if (!response.ok) throw new Error(String(response.status));
  return (await response.json()) as Pack;
}
