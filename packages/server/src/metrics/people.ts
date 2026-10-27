import type { People, Role } from '@svoyak/protocol';
import type { RoomRecord } from '../rooms/room.ts';

/** Who is connected in a room, by role. */
export function connectedByRole(room: RoomRecord): Record<Role, number> {
  const counts: Record<Role, number> = { host: 0, player: 0, watcher: 0 };
  for (const member of room.members) {
    if (member.connected) counts[member.role] += 1;
  }
  return counts;
}

/** Every connection, by what it is in a game; the rest are on the server in none. */
export function peopleNow(rooms: RoomRecord[], connections: number): People {
  const people = { hosts: 0, players: 0, watchers: 0 };
  for (const room of rooms) {
    const inRoom = connectedByRole(room);
    people.hosts += inRoom.host;
    people.players += inRoom.player;
    people.watchers += inRoom.watcher;
  }
  const inGames = people.hosts + people.players + people.watchers;
  return { ...people, elsewhere: Math.max(0, connections - inGames) };
}
