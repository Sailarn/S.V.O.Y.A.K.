import { useEffect, useState } from 'react';
import { deviceStorage } from '@/lib/deviceStorage';
import { fetchRoom } from '@/net/rooms';
import { type ContinueOffer, continueOffer } from '@/state/continue';
import { forgetMyGame, type RoomMemory, readLastGame, readMyGames } from '@/state/roomMemory';

/** The games in this browser's list that the server still has (D-166), in the server's own
 *  words — the one the Continue card already offers left out. */
export function myGameOffers(
  games: RoomMemory[],
  offers: Array<ContinueOffer | null>,
  continued: string | null,
): ContinueOffer[] {
  return offers.filter(
    (offer): offer is ContinueOffer =>
      offer !== null &&
      !(offer.roomId === continued && offer.stage === 'playing') &&
      games.some((game) => game.roomId === offer.roomId),
  );
}

export function useMyGames(): { games: ContinueOffer[]; forget: (roomId: string) => void } {
  const [games, setGames] = useState<ContinueOffer[]>([]);

  useEffect(() => {
    const remembered = readMyGames(deviceStorage());
    if (remembered.length === 0) return;

    let cancelled = false;
    void Promise.all(
      remembered.map(async (memory) => {
        const listing = await fetchRoom(memory.roomId);
        // A game the server no longer has leaves the list for good.
        if (!listing) forgetMyGame(memory.roomId);
        return continueOffer(memory, listing);
      }),
    ).then((offers) => {
      if (cancelled) return;
      const last = readLastGame(deviceStorage());
      setGames(myGameOffers(remembered, offers, last?.roomId ?? null));
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return {
    games,
    forget: (roomId) => {
      forgetMyGame(roomId);
      setGames((current) => current.filter((game) => game.roomId !== roomId));
    },
  };
}
