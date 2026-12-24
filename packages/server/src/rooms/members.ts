import { randomBytes, randomUUID } from 'node:crypto';
import type { FeedEvent, Role } from '@svoyak/protocol';
import { colorOf } from './playerColors.ts';
import { type Member, note, type RoomRecord, seatFor } from './room.ts';
import { remember } from './store.ts';

/** A player id: short, random, and nothing like the token. */
function newPlayerId(): string {
  return randomBytes(6).toString('hex');
}

/** The id the logs know this person by — given now to a place saved before there were ids,
 *  and kept from then on. */
export function playerIdOf(member: Member): string {
  member.playerId ??= newPlayerId();
  return member.playerId;
}

/** Who is in a room, and how they come, go and drop off — each change written through
 *  `remember`, so the room's file and its watchers hear of it. */

export interface Admission {
  member: Member;
  room: RoomRecord;
}

/** Puts a person in a room: back in their own seat if they have been here before,
 *  otherwise into the first free one. */
export function admit(
  room: RoomRecord,
  role: Role,
  person: { name: string; pic: string | null; token?: string },
): Admission | null {
  const returning = person.token
    ? room.members.find((member) => member.token === person.token)
    : undefined;

  if (returning) {
    const wasAway = !returning.connected;
    returning.name = person.name;
    returning.pic = person.pic;
    returning.connected = true;
    delete returning.awaySince;
    delete returning.hiddenSince;
    if (wasAway) note(room, { kind: 'event', who: returning.name, event: 'back' });
    remember(room);
    return { member: returning, room };
  }

  const given = role === 'player' ? seatFor(room, person.name) : null;
  if (role === 'player' && given === null) return null;
  // Whoever held the seat while away gives it up to the person sitting down in it.
  if (given?.away) forget(room, given.away.token, 'seatTaken');
  const seat = given?.seat ?? null;

  const member: Member = {
    token: randomUUID(),
    playerId: newPlayerId(),
    role,
    seat,
    name: person.name,
    pic: person.pic,
    connected: true,
    ready: false,
  };
  room.members.push(member);
  // A seat taken once the game is on is bound to its taker's name, as at the start (D-28) —
  // a rename later shows beside it; a seat somebody held before keeps their name.
  if (seat !== null && room.startedAt !== null) room.bound[seat] ??= member.name;
  note(room, { kind: 'event', who: member.name, event: 'joined' });
  remember(room);
  return { member, room };
}

/** A person who drops keeps what they held, in every role: a phone that locked or a laptop
 *  that slept comes back to its own seat without being asked anything (D-28). What being
 *  away does not do is hold a role shut — the room counts who is connected, so the host
 *  slot is free while nobody is sitting in it (D-43). */
export function markAway(room: RoomRecord, token: string): void {
  const member = room.members.find((entry) => entry.token === token);
  if (!member) return;

  member.connected = false;
  member.awaySince = Date.now();
  // Ready is a claim about right now. Somebody whose phone is in their pocket is not
  // ready, and the host counting them would be counting a ghost.
  member.ready = false;
  note(room, { kind: 'event', who: member.name, event: 'away' });
  remember(room);
}

/** Gives up a place entirely. A dropped player keeps their seat, but a socket that asks
 *  to join again has left the place it held. */
export function forget(
  room: RoomRecord,
  token: string,
  /** What the room should say about it. `null` for a departure nobody needs told about,
   *  such as changing role, which is one person leaving and arriving in one breath. */
  event: FeedEvent | null = 'left',
): void {
  const leaving = room.members.find((member) => member.token === token);
  // Said while they are still in the room, so the line has their colour.
  if (leaving && event) note(room, { kind: 'event', who: leaving.name, event });
  room.members = room.members.filter((member) => member.token !== token);
  remember(room);
}

/** A player's own signal that they are ready. Nobody else's to set. */
export function setReady(room: RoomRecord, token: string, ready: boolean): void {
  const member = room.members.find((entry) => entry.token === token);
  if (member?.role !== 'player') return;

  member.ready = ready;
  remember(room);
}

export function say(room: RoomRecord, token: string, text: string): void {
  const member = room.members.find((entry) => entry.token === token);
  if (!member) return;

  note(room, {
    kind: 'chat',
    who: member.name,
    text,
    role: member.role,
    // From the person, not their name: two people may share one.
    colors: member.role === 'player' ? { [member.name]: colorOf(room, member) } : {},
  });
  remember(room);
}
