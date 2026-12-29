import { createServer, type Server } from 'node:http';
import { parseClientMessage, SOCKET_PATH } from '@svoyak/protocol';
import { type WebSocket, WebSocketServer } from 'ws';
import { announceService } from './control/announce.ts';
import { startDiagnostics } from './diagnostics/index.ts';
import { sweepRoomLogs } from './diagnostics/writer.ts';
import { handleHttp } from './http.ts';
import { clientAddress } from './limits/address.ts';
import { ConnectionCount } from './limits/connections.ts';
import { RateLimit } from './limits/rateLimit.ts';
import { count, notePeak, noteSentBytes } from './metrics/days.ts';
import { noteError } from './metrics/errors.ts';
import { pruneHistory } from './metrics/history.ts';
import { machineSentBytes } from './metrics/network.ts';
import { startRecorder } from './metrics/recorder.ts';
import { watchConnections } from './metrics/snapshot.ts';
import { watchVisitors } from './metrics/visitors.ts';
import { expirePacks } from './packs/registry.ts';
import { handleMessage } from './rooms/live/dispatch.ts';
import { handleDisconnect } from './rooms/live/membership.ts';
import { releaseAwayEverywhere } from './rooms/live/release.ts';
import { holdGamesWhenPaused } from './rooms/live/serviceHold.ts';
import { send } from './rooms/live/session.ts';
import { sweepSetAside } from './rooms/roomFiles.ts';
import { expireVacantRooms, packsInUse, pauseRunningGames, roomIds } from './rooms/store.ts';
import { sweepSounds } from './sounds/store.ts';

const HEARTBEAT_MS = 15_000;
/** How often held places are checked for having run out (D-107). */
const RELEASE_CHECK_MS = 15_000;
/** How often rooms and packs past their day are deleted (D-162). */
const SWEEP_MS = 60 * 60 * 1000;
/** Messages smaller than this go as they are: compressing a buzz saves nothing. A room
 *  update — tens of kilobytes of JSON — shrinks five- to tenfold. */
const COMPRESS_FROM_BYTES = 1024;
/** The largest message a browser may send (D-163): a few hundred bytes of JSON, a module's
 *  views a few tens of kilobytes — and the library's own limit is 100 MB. */
export const MAX_MESSAGE_BYTES = 256 * 1024;
/** How long a download still on its way may hold up the server's stop: nobody can connect
 *  meanwhile, and a phone that lost its network would hold it for good. */
export const DOWNLOADS_GRACE_MS = 2_000;
const SECOND_MS = 1000;
/** The one key a connection's own message allowance is counted under. */
const OWN_MESSAGES = 'messages';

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
    // The fastest compression: a room update shrinks nearly as much, and every update is
    // compressed once per screen in the room, so its cost is paid a dozen times a move.
    perMessageDeflate: { threshold: COMPRESS_FROM_BYTES, zlibDeflateOptions: { level: 1 } },
    maxPayload: MAX_MESSAGE_BYTES,
  });
  diagnostics?.watch(sockets);
  watchVisitors(sockets);
  const stopHold = holdGamesWhenPaused();
  const connections = new ConnectionCount();
  watchConnections(() => connections.size);
  const stopRecorder = startRecorder(() => connections.size);

  http.on('upgrade', (req, socket, head) => {
    if (req.url !== SOCKET_PATH) {
      socket.destroy();
      return;
    }
    // Past its share of connections an address is turned away before the handshake (D-163);
    // the browser tries again as after any dropped connection.
    const address = clientAddress(req);
    if (!connections.admit(address)) {
      count('refused');
      socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
      return;
    }
    notePeak('peakConnections', connections.size);
    // Counted out when the connection underneath closes — a failed handshake included.
    socket.once('close', () => connections.release(address));
    sockets.handleUpgrade(req, socket, head, (ws) => sockets.emit('connection', ws, req));
  });

  sockets.on('connection', (socket) => {
    send(socket, { t: 'welcome', serverTime: Date.now() });
    const messages = new RateLimit('SVOYAK_MESSAGES_PER_SECOND', SECOND_MS);

    socket.on('message', (raw) => {
      // Past its allowance a connection's messages are dropped unread (D-163).
      if (!messages.take(OWN_MESSAGES)) return;
      // Everything a browser sends is checked before anything acts on it.
      const message = parseClientMessage(String(raw));
      if (!message) return;

      handleMessage(socket, message);
    });

    socket.on('close', () => handleDisconnect(socket));
    // A frame too big or malformed is the browser's fault, not the server's: `ws` closes the
    // socket itself, and the error is only how it says so.
    socket.on('error', () => undefined);
  });
  const stopAnnouncing = announceService(sockets);

  const heartbeat = startHeartbeat(sockets);
  // Places held for people who dropped are freed once their time is up (D-107).
  const release = setInterval(() => releaseAwayEverywhere(Date.now()), RELEASE_CHECK_MS);
  release.unref();
  // Rooms nobody has been in for a day go, then the packs no room points at any more
  // (D-162), then the sounds (D-103) and diagnostics logs no room holds. Hourly, and once at
  // startup.
  const housekeeping = [
    // The traffic out is read hourly too, so each day's share lands on its own day (D-164).
    () => {
      const sent = machineSentBytes();
      if (sent !== null) noteSentBytes(sent);
    },
    () => expireVacantRooms(),
    () => expirePacks(packsInUse()),
    () => sweepSetAside(),
    () => sweepSounds(roomIds()),
    () => sweepRoomLogs(roomIds()),
    () => pruneHistory(),
  ];
  // Each step on its own: a disk that refuses one never skips the rest, nor stops the server
  // starting. What failed waits for the next hour, and shows on the stats page.
  const tidy = () => {
    for (const step of housekeeping) {
      try {
        step();
      } catch (error) {
        noteError(error);
      }
    }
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
        stopRecorder();
        stopHold();
        stopAnnouncing();
        const logged = diagnostics?.stop();
        clearInterval(heartbeat);
        clearInterval(release);
        clearInterval(sweep);
        for (const socket of sockets.clients) socket.terminate();
        sockets.close();
        const cutOff = setTimeout(() => http.closeAllConnections(), DOWNLOADS_GRACE_MS);
        http.close((error) => {
          clearTimeout(cutOff);
          if (error) reject(error);
          // The diagnostics log written out before the server is said to be gone.
          else void Promise.resolve(logged).then(() => resolve());
        });
      }),
  };
}
