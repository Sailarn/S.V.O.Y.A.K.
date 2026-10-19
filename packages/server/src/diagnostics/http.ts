import type { IncomingMessage, ServerResponse } from 'node:http';
import { everyRoom } from '../rooms/store.ts';
import { browserOf } from './browser.ts';
import { byteSize } from './bytes.ts';
import type { RoomLogs } from './writer.ts';

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

/** Where the log's lines go — only `note` is needed here. */
type Notes = Pick<RoomLogs, 'note'>;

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

/** Counts the body bytes a reply writes. Its headers can't tell: one set through `writeHead`
 *  is never seen by `getHeader`, and a range or a stream may stop short of it anyway. */
function countBytes(res: ServerResponse): () => number {
  let bytes = 0;
  const write = res.write.bind(res) as (...args: unknown[]) => boolean;
  const end = res.end.bind(res) as (...args: unknown[]) => ServerResponse;
  Object.assign(res, {
    write: (chunk: unknown, ...rest: unknown[]) => {
      bytes += byteSize(chunk);
      return write(chunk, ...rest);
    },
    end: (chunk?: unknown, ...rest: unknown[]) => {
      if (typeof chunk !== 'function') bytes += byteSize(chunk);
      return end(chunk, ...rest);
    },
  });
  return () => bytes;
}

/** Wraps the server's HTTP handler (D-137): each media and sound file served is noted in its
 *  room's log once the reply is over — which file, for which browser, what part of it, how
 *  many bytes, how long it took, and whether the screen walked away before the end. Everything else passes by
 *  untouched. */
export function watchHttp(handler: Handler, logs: Notes): Handler {
  return (req, res) => {
    try {
      const path = new URL(req.url ?? '/', 'http://local').pathname;
      const target = req.method === 'GET' ? roomsFor(path) : null;
      if (target && target.rooms.length > 0) {
        const startedAt = Date.now();
        const written = countBytes(res);
        res.on('close', () => {
          try {
            const entry = {
              kind: target.kind,
              file: target.file,
              browser: browserOf(req.headers.cookie),
              range: req.headers.range ?? null,
              status: res.statusCode,
              bytes: written(),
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
