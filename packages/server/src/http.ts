import type { IncomingMessage, ServerResponse } from 'node:http';
import { networkInterfaces } from 'node:os';
import {
  type ApiError,
  CreateRoom,
  HEALTH_PATH,
  type HealthResponse,
  HOST_KEY_HEADER,
  NETWORK_PATH,
  type NetworkInfo,
  PACK_NAME_HEADER,
  PACKS_PATH,
  type PackUploadResult,
  ROOMS_PATH,
  SoundMap,
  type SoundUploadResult,
} from '@svoyak/protocol';
import { PackParseError } from '@svoyak/siq';
import { adminRoute } from './admin/routes.ts';
import { adminAppRoute, appRoute, isApiPath } from './app.ts';
import { serviceRoute } from './control/route.ts';
import { clientAddress } from './limits/address.ts';
import { type Refusal, refusePackUpload, refuseRoom, refuseSoundUpload } from './limits/gates.ts';
import { mediaRoute } from './media/routes.ts';
import { count, notePeak } from './metrics/days.ts';
import { networkInfo } from './network.ts';
import { importPack, PackTooLargeError } from './packs/import.ts';
import { isPlayable, markUsed } from './packs/registry.ts';
import { PackNotFound, readPack, serveMedia } from './packs/serve.ts';
import { packSummary } from './packs/summary.ts';
import { closeRoom } from './rooms/live/membership.ts';
import { commit } from './rooms/live/session.ts';
import { listingOf, type RoomRecord } from './rooms/room.ts';
import { everyRoom, listRooms, openRoom, roomById, roomByPin } from './rooms/store.ts';
import {
  NotAudioError,
  SoundTooLargeError,
  sendSound,
  storedSound,
  storeSound,
} from './sounds/store.ts';

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function fail(res: ServerResponse, status: number, message: string): void {
  // A stream that failed halfway has already sent its headers. Reporting the error would
  // throw, and an unhandled throw here would take the whole server down with it.
  if (res.headersSent) {
    res.destroy();
    return;
  }
  const body: ApiError = { error: message };
  sendJson(res, status, body);
}

/** Answers a refused request (D-163). Whatever the browser was still sending is drained
 *  rather than read, so it does not land on the disk. */
function refuse(req: IncomingMessage, res: ServerResponse, refusal: Refusal): void {
  req.resume();
  fail(res, refusal.status, refusal.message);
}

function fileNameOf(req: IncomingMessage): string {
  const header = req.headers[PACK_NAME_HEADER];
  const raw = Array.isArray(header) ? header[0] : header;
  if (!raw) return 'pack.siq';
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** The host sends the `.siq` as the request body; the server stores it and answers with
 *  what the pack contains and what is wrong with it. Nothing about a pack's contents is
 *  ever a reason to refuse it (D-29). */
async function uploadPack(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const refusal = refusePackUpload(clientAddress(req));
  if (refusal) {
    refuse(req, res, refusal);
    return;
  }
  try {
    const imported = await importPack(fileNameOf(req), req);
    count('packsUploaded');
    const body: PackUploadResult = imported;
    sendJson(res, 201, body);
  } catch (error) {
    if (error instanceof PackTooLargeError) {
      fail(res, 413, error.message);
      return;
    }
    if (error instanceof PackParseError) {
      fail(res, 415, error.message);
      return;
    }
    fail(res, 400, error instanceof Error ? error.message : 'The pack could not be read.');
  }
}

/** Whether this request comes from the browser that opened the room (D-41). */
function fromHost(req: IncomingMessage, room: RoomRecord): boolean {
  return req.headers[HOST_KEY_HEADER] === room.hostKey;
}

/** The host sends one of the room's sounds (D-103): the file as the request body, answered
 *  with the id the room plays it under. */
async function uploadSound(
  req: IncomingMessage,
  res: ServerResponse,
  room: RoomRecord,
): Promise<void> {
  if (!fromHost(req, room)) {
    fail(res, 403, 'Only the host can give this game its sounds.');
    return;
  }
  const refusal = refuseSoundUpload(clientAddress(req));
  if (refusal) {
    refuse(req, res, refusal);
    return;
  }
  try {
    const body: SoundUploadResult = { id: await storeSound(room.roomId, req) };
    sendJson(res, 201, body);
  } catch (error) {
    if (error instanceof SoundTooLargeError) {
      fail(res, 413, error.message);
      return;
    }
    if (error instanceof NotAudioError) {
      fail(res, 415, error.message);
      return;
    }
    fail(res, 400, 'The sound could not be stored.');
  }
}

/** One of the room's sounds, played by every device in it. */
function getSound(room: RoomRecord, hash: string, res: ServerResponse): void {
  const sound = storedSound(room.roomId, hash);
  if (!sound) {
    fail(res, 404, 'That sound is not on the server.');
    return;
  }
  void sendSound(sound, res).catch(() => res.destroy());
}

/** The host sets what the room plays (D-103) — at its creation and mid-game alike — and
 *  every device is told. */
async function setSoundMap(
  req: IncomingMessage,
  res: ServerResponse,
  room: RoomRecord,
): Promise<void> {
  if (!fromHost(req, room)) {
    fail(res, 403, 'Only the host can give this game its sounds.');
    return;
  }
  try {
    const parsed = SoundMap.safeParse(await readBody(req));
    if (!parsed.success) {
      fail(res, 400, 'That is not a sound map the server understands.');
      return;
    }
    room.rules = { ...room.rules, soundMap: parsed.data };
    commit(room);
    res.writeHead(204).end();
  } catch {
    fail(res, 400, 'That is not a sound map the server understands.');
  }
}

/** `/api/packs/<id>` and `/api/packs/<id>/media/<entry inside the pack>`. */
function packRoute(url: string): { packId: string; entry?: string } | null {
  const match = /^\/api\/packs\/([0-9a-f]{64})(?:\/media\/(.+))?$/.exec(url.split('?')[0] ?? '');
  if (!match) return null;
  const [, packId, entry] = match;
  return entry === undefined ? { packId: packId ?? '' } : { packId: packId ?? '', entry };
}

async function getPack(
  route: { packId: string; entry?: string },
  req: IncomingMessage,
  res: ServerResponse,
) {
  try {
    if (route.entry === undefined) {
      sendJson(res, 200, await readPack(route.packId));
      return;
    }
    await serveMedia(route.packId, route.entry, req.headers.range, res);
  } catch (error) {
    if (error instanceof PackNotFound) {
      fail(res, 404, 'That pack is no longer on the server.');
      return;
    }
    fail(res, 500, error instanceof Error ? error.message : 'The pack could not be read.');
  }
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

/** Creating a room needs a pack that is actually on the server: everything else about the
 *  game can be changed later, but a game without its questions is not a game. */
async function createRoomRoute(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const parsed = CreateRoom.safeParse(await readBody(req));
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

function roomsRoute(req: IncomingMessage, res: ServerResponse, url: URL): boolean {
  if (req.method === 'POST' && url.pathname === ROOMS_PATH) {
    void createRoomRoute(req, res);
    return true;
  }

  if (req.method === 'GET' && url.pathname === ROOMS_PATH) {
    sendJson(res, 200, { rooms: listRooms(url.searchParams.get('q') ?? '') });
    return true;
  }

  const byPin = /^\/api\/rooms\/by-pin\/(\d{6})$/.exec(url.pathname);
  if (req.method === 'GET' && byPin) {
    const room = roomByPin(byPin[1] ?? '');
    if (!room) {
      fail(res, 404, 'No game with that code.');
      return true;
    }
    sendJson(res, 200, { roomId: room.roomId, name: room.name, locked: room.password !== '' });
    return true;
  }

  // A room's own sounds, and what it plays (D-103).
  const sounds = /^\/api\/rooms\/([0-9a-f-]{36})\/(sounds|sound-map)(?:\/([0-9a-f]{64}))?$/.exec(
    url.pathname,
  );
  if (sounds) {
    const [, roomId = '', part, hash] = sounds;
    const room = roomById(roomId);
    if (!room) fail(res, 404, 'That game is gone.');
    else if (part === 'sound-map' && req.method === 'PUT' && !hash)
      void setSoundMap(req, res, room);
    else if (part === 'sounds' && req.method === 'POST' && !hash) void uploadSound(req, res, room);
    // HEAD tells a device the sound is there without sending it.
    else if (part === 'sounds' && hash && (req.method === 'GET' || req.method === 'HEAD')) {
      getSound(room, hash, res);
    } else fail(res, 405, 'Not something this address does.');
    return true;
  }

  const byId = /^\/api\/rooms\/([0-9a-f-]{36})$/.exec(url.pathname);
  if (byId) {
    const room = roomById(byId[1] ?? '');
    if (!room) {
      fail(res, 404, 'That game is gone.');
      return true;
    }

    if (req.method === 'GET') {
      sendJson(res, 200, listingOf(room));
      return true;
    }

    // Only the browser that opened the room may close it (D-41).
    if (req.method === 'DELETE') {
      if (req.headers['x-host-key'] !== room.hostKey) {
        fail(res, 403, 'Only the host can remove this game.');
        return true;
      }
      closeRoom(room.roomId, 'host');
      res.writeHead(204).end();
      return true;
    }
  }

  return false;
}

export function handleHttp(req: IncomingMessage, res: ServerResponse): void {
  if (serviceRoute(req, res)) return;
  if (req.method === 'GET' && req.url === NETWORK_PATH) {
    const body: NetworkInfo = networkInfo(process.env.SVOYAK_PUBLIC_URL, networkInterfaces());
    sendJson(res, 200, body);
    return;
  }

  if (req.method === 'GET' && req.url === HEALTH_PATH) {
    const body: HealthResponse = { ok: true, serverTime: Date.now() };
    sendJson(res, 200, body);
    return;
  }

  if (req.method === 'POST' && req.url === PACKS_PATH) {
    void uploadPack(req, res);
    return;
  }

  const url = new URL(req.url ?? '/', 'http://localhost');
  if (roomsRoute(req, res, url)) return;
  if (adminRoute(req, res, url)) return;
  if (adminAppRoute(req, res, url)) return;
  if (mediaRoute(req, res, url)) return;

  const route = req.method === 'GET' ? packRoute(req.url ?? '') : null;
  if (route) {
    void getPack(route, req, res);
    return;
  }
  // Last: the API's routes win, and only what none of them claims is the app's (D-130).
  if (appRoute(req, res, url)) return;

  if (isApiPath(url.pathname)) fail(res, 404, 'Nothing at that address.');
  else res.writeHead(404).end();
}
