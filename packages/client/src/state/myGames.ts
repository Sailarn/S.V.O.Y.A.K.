import type { Role } from '@svoyak/protocol';
import { useEffect, useState } from 'react';
import { deviceStorage } from '@/lib/deviceStorage';
import { fetchRoom } from '@/net/rooms';
import { type ContinueOffer, continueOffer } from '@/state/continue';
import { forgetMyGame, type RoomMemory, readMyGames } from '@/state/roomMemory';

/** One game this browser was in, as the server has it now, with who this person was there. */
export interface MyGame extends ContinueOffer {
  role: Role;
  /** When this browser was last let in. */
  at: number;
}

/** A remembered game as the server has it. One it no longer has leaves the list for good; one
 *  it could not tell about is only left out this time. */
export async function lookUpGame(memory: RoomMemory): Promise<MyGame | null> {
  try {
    const listing = await fetchRoom(memory.roomId);
    if (!listing) forgetMyGame(memory.roomId);
    const offer = continueOffer(memory, listing);
    return offer && { ...offer, role: memory.role, at: memory.at };
  } catch {
    return null;
  }
}

/** Every game this browser was in that the server still has (D-166), the latest first; null
 *  while it is asked. */
export function useMyGames(): MyGame[] | null {
  const [games, setGames] = useState<MyGame[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all(readMyGames(deviceStorage()).map(lookUpGame)).then((found) => {
      if (!cancelled) setGames(found.filter((game) => game !== null));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return games;
}
