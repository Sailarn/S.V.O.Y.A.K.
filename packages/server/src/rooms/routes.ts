import type { IncomingMessage, ServerResponse } from 'node:http';
import { CreateRoom, ROOMS_PATH } from '@svoyak/protocol';
import { clientAddress } from '../limits/address.ts';
import { refuseRoom } from '../limits/gates.ts';
import { count, notePeak } from '../metrics/days.ts';
import { isPlayable, markUsed } from '../packs/registry.ts';
import { packSummary } from '../packs/summary.ts';
import { fail, sendJson } from '../reply.ts';
import { jsonBodyOf } from '../requestBody.ts';
import { roomSoundsRoute, SOUND_PARTS } from '../sounds/routes.ts';
import { fromHost } from './hostRequest.ts';
import { closeRoom } from './live/membership.ts';
import { listingOf } from './room.ts';
import { roundMediaRoute } from './roundMedia.ts';
import { everyRoom, listRooms, openRoom, roomById, roomByPin } from './store.ts';

const ROOM_GONE = 'That game is gone.';
/** A room's id, as its address carries it. */
const ROOM_ID = '([0-9a-f-]{36})';
const BY_PIN = new RegExp(`^${ROOMS_PATH}/by-pin/(\\d{6})$`);
const BY_ID = new RegExp(`^${ROOMS_PATH}/${ROOM_ID}$`);
const ROUND_MEDIA = new RegExp(`^${ROOMS_PATH}/${ROOM_ID}/media/(\\d{1,3})$`);
const SOUNDS = new RegExp(
  `^${ROOMS_PATH}/${ROOM_ID}/(${SOUND_PARTS.sounds}|${SOUND_PARTS.soundMap})(?:/([0-9a-f]{64}))?$`,
);

/** Creating a room needs a pack that is actually on the server: everything else about the
 *  game can be changed later, but a game without its questions is not a game. */
async function createRoomRoute(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const parsed = CreateRoom.safeParse(await jsonBodyOf(req));
    if (!parsed.success) {
      fail(res, 400, 'Those game settings are not something the server understands.');
      return;
    }

    const summary = await packSummary(parsed.data.packId);
    // Packs are deleted a day after the last room that used them (D-162).
    if (!summary || !isPlayable(parsed.data.packId)) {
      fail(res, 404, 'That pack is no longer on the server. Upload it again.');
      return;
    }

    const refusal = refuseRoom(clientAddress(req), everyRoom().length);
    if (refusal) {
      fail(res, refusal.status, refusal.message);
      return;
    }

    const room = openRoom(parsed.data, summary.name);
    markUsed(parsed.data.packId);
    count('roomsOpened');
    notePeak('peakRooms', everyRoom().length);
    sendJson(res, 201, { roomId: room.roomId, pin: room.pin, hostKey: room.hostKey });
  } catch (error) {
    fail(res, 400, error instanceof Error ? error.message : 'The room could not be created.');
  }
}

/** One room by its id: its listing, or — for the browser that opened it alone (D-41) — its
 *  removal. */
function roomRoute(req: IncomingMessage, res: ServerResponse, roomId: string): boolean {
  const room = roomById(roomId);
  if (!room) {
    fail(res, 404, ROOM_GONE);
    return true;
  }
  if (req.method === 'GET') {
    sendJson(res, 200, listingOf(room));
    return true;
  }
  if (req.method !== 'DELETE') return false;
  if (!fromHost(req, room)) {
    fail(res, 403, 'Only the host can remove this game.');
    return true;
  }
  closeRoom(room.roomId, 'host');
  res.writeHead(204).end();
  return true;
}

/** The rooms' part of the API. True when the request was its. */
export function roomsRoute(req: IncomingMessage, res: ServerResponse, url: URL): boolean {
  if (url.pathname === ROOMS_PATH && req.method === 'POST') {
    void createRoomRoute(req, res);
    return true;
  }
  if (url.pathname === ROOMS_PATH && req.method === 'GET') {
    sendJson(res, 200, { rooms: listRooms(url.searchParams.get('q') ?? '') });
    return true;
  }

  const byPin = BY_PIN.exec(url.pathname);
  if (req.method === 'GET' && byPin) {
    const room = roomByPin(byPin[1] ?? '');
    if (!room) fail(res, 404, 'No game with that code.');
    else sendJson(res, 200, { roomId: room.roomId, name: room.name, locked: room.password !== '' });
    return true;
  }

  // A round's files, for every screen to load ahead of its questions.
  const roundMedia = req.method === 'GET' ? ROUND_MEDIA.exec(url.pathname) : null;
  if (roundMedia) {
    const [, roomId = '', round = ''] = roundMedia;
    const room = roomById(roomId);
    if (!room) fail(res, 404, ROOM_GONE);
    else void roundMediaRoute(res, room, Number(round));
    return true;
  }

  // A room's own sounds, and what it plays (D-103).
  const sounds = SOUNDS.exec(url.pathname);
  if (sounds) {
    const [, roomId = '', part = '', hash] = sounds;
    const room = roomById(roomId);
    if (!room) fail(res, 404, ROOM_GONE);
    else roomSoundsRoute(req, res, room, { part, hash });
    return true;
  }

  const byId = BY_ID.exec(url.pathname);
  return byId ? roomRoute(req, res, byId[1] ?? '') : false;
}
