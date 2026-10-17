import type { IncomingMessage, ServerResponse } from 'node:http';
import { everyRoom } from '../rooms/store.ts';
import type { RoomLogs } from './writer.ts';

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

const PACK_MEDIA = /^\/api\/packs\/([^/]+)\/media\/(.+)$/;
const ROOM_SOUND = /^\/api\/rooms\/([^/]+)\/sounds\/([^/]+)$/;

/** The rooms a request's file belongs to: a sound's own room, or every room playing the pack
 *  a media file comes from — the same file serves them all. */
function roomsFor(path: string): { kind: string; rooms: string[]; file: string } | null {
  const media = PACK_MEDIA.exec(path);
  if (media) {
    const [, packId, file] = media;
    const rooms = everyRoom()
      .filter((room) => room.packId === packId && room.endedAt === null)
      .map((room) => room.roomId);
    return { kind: 'media', rooms, file: decodeURIComponent(file ?? '') };
  }
  const sound = ROOM_SOUND.exec(path);
  if (sound) return { kind: 'sound', rooms: [sound[1] ?? ''], file: sound[2] ?? '' };
  return null;
}

/** Wraps the server's HTTP handler (D-137): each media and sound file served is noted in its
 *  room's log once the reply is over — which file, what part of it, how many bytes, how long
 *  it took, and whether the screen walked away before the end. Everything else passes by
 *  untouched. */
export function watchHttp(handler: Handler, logs: RoomLogs): Handler {
  return (req, res) => {
    try {
      const path = new URL(req.url ?? '/', 'http://local').pathname;
      const target = req.method === 'GET' ? roomsFor(path) : null;
      if (target && target.rooms.length > 0) {
        const startedAt = Date.now();
        res.on('close', () => {
          try {
            const entry = {
              kind: target.kind,
              file: target.file,
              range: req.headers.range ?? null,
              status: res.statusCode,
              bytes: Number(res.getHeader('content-length') ?? 0),
              ms: Date.now() - startedAt,
              finished: res.writableFinished,
            };
            for (const roomId of target.rooms) logs.note(roomId, entry);
          } catch {
            // The log never gets in the game's way.
          }
        });
      }
    } catch {
      // As above.
    }
    handler(req, res);
  };
}
