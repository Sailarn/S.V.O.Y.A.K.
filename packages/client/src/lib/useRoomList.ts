import { ROOMS_PATH, type RoomListing } from '@svoyak/protocol';
import { useEffect, useState } from 'react';
import { connection } from '@/net/connection';

/** The open games matching `query`, kept current while the screen is open. */
export function useRoomList(query: string): RoomListing[] {
  const [rooms, setRooms] = useState<RoomListing[]>([]);
  // The list is asked for once, then again whenever the server says it has changed (D-147)
  // — and on every (re)connection, which may have missed a change.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch(`${ROOMS_PATH}?q=${encodeURIComponent(query)}`);
        if (!response.ok || cancelled) return;
        const body = (await response.json()) as { rooms: RoomListing[] };
        if (!cancelled) setRooms(body.rooms);
      } catch {
        // The server is out of reach: the next reconnection asks again.
      }
    };
    let online = false;
    const stopState = connection.subscribe((state) => {
      const nowOnline = state.status === 'online';
      if (nowOnline && !online) {
        connection.send({ t: 'watch_rooms', on: true });
        void load();
      }
      online = nowOnline;
    });
    const stopMessages = connection.onMessage((message) => {
      if (message.t === 'rooms_changed') void load();
    });
    void load();
    return () => {
      cancelled = true;
      stopState();
      stopMessages();
      connection.send({ t: 'watch_rooms', on: false });
    };
  }, [query]);
  return rooms;
}
