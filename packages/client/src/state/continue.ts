import type { RoomListing } from '@svoyak/protocol';
import { useEffect, useState } from 'react';
import { deviceStorage } from '@/lib/deviceStorage';
import { fetchRoom } from '@/net/rooms';
import { forgetLastGame, type RoomMemory, readLastGame } from '@/state/roomMemory';

/** One game, offered on the menu: the last one this browser was in, as the server sees it
 *  right now. */
export interface ContinueOffer {
  roomId: string;
  name: string;
  packName: string;
  players: number;
  seats: number;
  /** Not begun, being played, or over — an ended game still opens on its final standings. */
  stage: 'lobby' | 'playing' | 'ended';
  /** This browser still holds its place and walks straight in. Otherwise it is asked who
   *  it wants to be, like anyone else arriving by link. */
  returning: boolean;
}

function stageOf(listing: RoomListing): ContinueOffer['stage'] {
  if (listing.endedAt !== null) return 'ended';
  return listing.startedAt === null ? 'lobby' : 'playing';
}

/** Only ever offers a room the server still has, and describes it in the server's words —
 *  a card that opens a game which no longer exists is worse than no card. */
export function continueOffer(
  memory: RoomMemory | null,
  listing: RoomListing | null,
): ContinueOffer | null {
  if (!memory || !listing || listing.roomId !== memory.roomId) return null;

  return {
    roomId: listing.roomId,
    name: listing.name,
    packName: listing.packName,
    players: listing.players,
    seats: listing.seats,
    stage: stageOf(listing),
    returning: memory.left !== true,
  };
}

export function useContinueOffer(): { offer: ContinueOffer | null; forget: () => void } {
  const [offer, setOffer] = useState<ContinueOffer | null>(null);

  useEffect(() => {
    const memory = readLastGame(deviceStorage());
    if (!memory) return;

    let cancelled = false;
    void fetchRoom(memory.roomId)
      .then((listing) => {
        if (cancelled) return;
        // A game that has been removed is forgotten here, so the menu stops offering it.
        if (!listing) {
          forgetLastGame();
          return;
        }
        setOffer(continueOffer(memory, listing));
      })
      // The server could not say: nothing to offer this time, and nothing to forget.
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, []);

  return {
    offer,
    forget: () => {
      forgetLastGame();
      setOffer(null);
    },
  };
}
