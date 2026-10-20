import { createServer, type Server } from 'node:http';
import { parseClientMessage, SOCKET_PATH } from '@svoyak/protocol';
import { type WebSocket, WebSocketServer } from 'ws';
import { startDiagnostics } from './diagnostics/index.ts';
import { handleHttp } from './http.ts';
import { messageBudget } from './messageBudget.ts';
import { expireMedia } from './packs/registry.ts';
import { handleMessage } from './rooms/live/dispatch.ts';
import { handleDisconnect } from './rooms/live/membership.ts';
import { releaseAwayEverywhere } from './rooms/live/release.ts';
import { send } from './rooms/live/session.ts';
import { packsInUse, pauseRunningGames, roomIds } from './rooms/store.ts';
import { sweepSounds } from './sounds/store.ts';

const HEARTBEAT_MS = 15_000;
/** How often held places are checked for having run out (D-107). */
const RELEASE_CHECK_MS = 15_000;
const SWEEP_MS = 24 * 60 * 60 * 1000;
/** Messages smaller than this go as they are: compressing a buzz saves nothing. A room
 *  update — tens of kilobytes of JSON — shrinks five- to tenfold. */
const COMPRESS_FROM_BYTES = 1024;
/** The most one message may weigh: the biggest a browser sends is a module's views, capped
 *  at a few tens of kilobytes each. Past it the socket is closed — the library's own default
 *  would hold 100 MB. */
export const MAX_MESSAGE_BYTES = 1024 * 1024;

export interface SvoyakServer {
  readonly http: Server;
  close(): Promise<void>;
}

/** Drops connections that stop answering pings, e.g. a phone that went to sleep. */
function startHeartbeat(sockets: WebSocketServer): NodeJS.Timeout {
  const alive = new WeakSet<WebSocket>();
  sockets.on('connection', (socket) => {
    alive.add(socket);
    socket.on('pong', () => alive.add(socket));
  });
  return setInterval(() => {
    for (const socket of sockets.clients) {
      if (!alive.has(socket)) {
        socket.terminate();
        continue;
      }
      alive.delete(socket);
      socket.ping();
    }
  }, HEARTBEAT_MS);
}

export function createSvoyakServer(): SvoyakServer {
  const diagnostics = startDiagnostics(process.env);
  const http = createServer(diagnostics?.http(handleHttp) ?? handleHttp);
  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_MESSAGE_BYTES,
    perMessageDeflate: { threshold: COMPRESS_FROM_BYTES },
  });
  diagnostics?.watch(sockets);

  http.on('upgrade', (req, socket, head) => {
    if (req.url !== SOCKET_PATH) {
      socket.destroy();
      return;
    }
    sockets.handleUpgrade(req, socket, head, (ws) => sockets.emit('connection', ws, req));
  });

  sockets.on('connection', (socket) => {
    send(socket, { t: 'welcome', serverTime: Date.now() });
    const withinBudget = messageBudget();

    socket.on('message', (raw) => {
      // A flood is dropped unread; everything else is checked before anything acts on it.
      if (!withinBudget()) return;
      const message = parseClientMessage(String(raw));
      if (!message) return;

      handleMessage(socket, message);
    });

    // A broken or oversized frame ends that socket: unheard, the error only reaches the
    // process's last-resort log and leaves the socket hanging.
    socket.on('error', () => socket.terminate());
    socket.on('close', () => handleDisconnect(socket));
  });

  const heartbeat = startHeartbeat(sockets);
  // Places held for people who dropped are freed once their time is up (D-107).
  const release = setInterval(() => releaseAwayEverywhere(Date.now()), RELEASE_CHECK_MS);
  release.unref();
  // Packs nobody is playing let go of their media after a fortnight. Once a day is often
  // enough for something measured in days, and the first sweep happens at startup.
  // Sounds no room holds any more go the same way (D-103).
  const tidy = () => {
    expireMedia(packsInUse());
    sweepSounds(roomIds());
  };
  tidy();
  const sweep = setInterval(tidy, SWEEP_MS);
  sweep.unref();

  return {
    http,
    close: () =>
      new Promise((resolve, reject) => {
        // Saved paused before anyone is cut off: the restart finds it as it stopped (D-130).
        pauseRunningGames();
        const logged = diagnostics?.stop();
        clearInterval(heartbeat);
        clearInterval(release);
        clearInterval(sweep);
        for (const socket of sockets.clients) socket.terminate();
        sockets.close();
        http.close((error) => {
          if (error) reject(error);
          // The diagnostics log written out before the server is said to be gone.
          else void Promise.resolve(logged).then(() => resolve());
        });
      }),
  };
}
