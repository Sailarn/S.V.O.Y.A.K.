import type { IncomingMessage, ServerResponse } from 'node:http';
import type { WebSocketServer } from 'ws';
import { roomById } from '../rooms/store.ts';
import { untilGameEnds } from './ended.ts';
import { followGameFlow } from './gameFlow.ts';
import { watchHttp } from './http.ts';
import { watchRooms } from './rooms.ts';
import { watchSockets } from './sockets.ts';
import { createRoomLogs } from './writer.ts';

/** The diagnostics log (D-137): one file of JSON lines per room, under `logs/rooms/` in the
 *  data folder — connections, round trips, buzzes, media and sound served, what the screens
 *  report, the game's state and its feed, every move with the clocks at that moment, and
 *  each step of a question's life with its clocks (D-207) — for reading after a game night, until a minute
 *  after the game ends. A debugging aid, not part of the game: it watches from the side, can
 *  never throw into it, and is on only with `SVOYAK_DIAGNOSTICS=1`. To take it out: this
 *  folder, `lib/diagnostics` in the client, `protocol/src/diagnostics.ts`, and the lines that
 *  call them. */
export interface Diagnostics {
  /** The server's HTTP handler, wrapped. */
  http: (
    handler: (req: IncomingMessage, res: ServerResponse) => void,
  ) => (req: IncomingMessage, res: ServerResponse) => void;
  /** Starts watching the server's sockets. */
  watch: (sockets: WebSocketServer) => void;
  /** Writes out what is held, and stops. */
  stop: () => Promise<void>;
}

/** The diagnostics log, when the environment asks for it; null otherwise. */
export function startDiagnostics(env: NodeJS.ProcessEnv): Diagnostics | null {
  if (env.SVOYAK_DIAGNOSTICS !== '1') return null;
  const logs = untilGameEnds(createRoomLogs(), roomById);
  let stopRooms: () => void = () => undefined;
  const stopFlow = followGameFlow(logs);
  return {
    http: (handler) => watchHttp(handler, logs),
    watch: (sockets) => {
      stopRooms = watchRooms(watchSockets(sockets, logs), logs);
    },
    stop: () => {
      stopRooms();
      stopFlow();
      return logs.stop();
    },
  };
}
