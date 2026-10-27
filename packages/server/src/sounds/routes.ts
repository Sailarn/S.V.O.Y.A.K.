import type { IncomingMessage, ServerResponse } from 'node:http';
import { SoundMap, type SoundUploadResult } from '@svoyak/protocol';
import { clientAddress } from '../limits/address.ts';
import { refuseSoundUpload } from '../limits/gates.ts';
import { fail, refuse, sendJson } from '../reply.ts';
import { jsonBodyOf } from '../requestBody.ts';
import { fromHost } from '../rooms/hostRequest.ts';
import { commit } from '../rooms/live/session.ts';
import type { RoomRecord } from '../rooms/room.ts';
import { NotAudioError, SoundTooLargeError, sendSound, storedSound, storeSound } from './store.ts';

const HOST_ONLY = 'Only the host can give this game its sounds.';
const NOT_A_SOUND_MAP = 'That is not a sound map the server understands.';

/** The parts of a room's address its sounds are under (D-103). */
export const SOUND_PARTS = { sounds: 'sounds', soundMap: 'sound-map' } as const;

/** The host sends one of the room's sounds (D-103): the file as the request body, answered
 *  with the id the room plays it under. */
async function uploadSound(
  req: IncomingMessage,
  res: ServerResponse,
  room: RoomRecord,
): Promise<void> {
  if (!fromHost(req, room)) {
    fail(res, 403, HOST_ONLY);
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
    fail(res, 403, HOST_ONLY);
    return;
  }
  try {
    const parsed = SoundMap.safeParse(await jsonBodyOf(req));
    if (!parsed.success) {
      fail(res, 400, NOT_A_SOUND_MAP);
      return;
    }
    room.rules = { ...room.rules, soundMap: parsed.data };
    commit(room);
    res.writeHead(204).end();
  } catch {
    fail(res, 400, NOT_A_SOUND_MAP);
  }
}

/** A room's sounds and what it plays: `part` of its address, and a sound's hash. */
export function roomSoundsRoute(
  req: IncomingMessage,
  res: ServerResponse,
  room: RoomRecord,
  { part, hash }: { part: string; hash: string | undefined },
): void {
  if (part === SOUND_PARTS.soundMap && req.method === 'PUT' && !hash) {
    void setSoundMap(req, res, room);
  } else if (part === SOUND_PARTS.sounds && req.method === 'POST' && !hash) {
    void uploadSound(req, res, room);
  } else if (
    part === SOUND_PARTS.sounds &&
    hash &&
    (req.method === 'GET' || req.method === 'HEAD')
  ) {
    // HEAD tells a device the sound is there without sending it.
    getSound(room, hash, res);
  } else fail(res, 405, 'Not something this address does.');
}
