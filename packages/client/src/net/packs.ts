import { PACK_KEY_HEADER, PACKS_PATH, type RoundMedia, roundMediaPath } from '@svoyak/protocol';
import type { Pack } from '@svoyak/siq';
import { packKeyFor } from '@/state/packKeys';

export { packEntryOf } from '@svoyak/siq';

/** A file inside a stored pack. The path is content-addressed and immutable, so the
 *  browser may cache it forever. */
export function mediaUrl(packId: string, entry: string): string {
  const path = entry
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  return `${PACKS_PATH}/${packId}/media/${path}`;
}

/** A pack's questions and answers — for the browser that uploaded it, which holds its key;
 *  refused to anyone else. */
export async function fetchPack(packId: string): Promise<Pack> {
  const key = packKeyFor(packId);
  const response = await fetch(`${PACKS_PATH}/${packId}`, {
    headers: key ? { [PACK_KEY_HEADER]: key } : {},
  });
  if (!response.ok) throw new Error(String(response.status));
  return (await response.json()) as Pack;
}

/** A round's files still to be shown, in no telling order: what every screen loads ahead. */
export async function fetchRoundMedia(roomId: string, roundIndex: number): Promise<string[]> {
  const response = await fetch(roundMediaPath(roomId, roundIndex));
  if (!response.ok) throw new Error(String(response.status));
  return ((await response.json()) as RoundMedia).entries;
}
