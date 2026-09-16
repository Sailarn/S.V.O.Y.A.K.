import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import {
  HEALTH_PATH,
  type HealthResponse,
  type ServerMessage,
  SOCKET_PATH,
} from '@svoyak/protocol';
import { type WebSocket, WebSocketServer } from 'ws';

const HEARTBEAT_MS = 15_000;

export interface SvoyakServer {
  readonly http: Server;
  close(): Promise<void>;
}

function send(socket: WebSocket, message: ServerMessage): void {
  socket.send(JSON.stringify(message));
}

function handleHttp(req: IncomingMessage, res: ServerResponse): void {
  if (req.method === 'GET' && req.url === HEALTH_PATH) {
    const body: HealthResponse = { ok: true, serverTime: Date.now() };
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
    return;
  }
  res.writeHead(404).end();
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
  const http = createServer(handleHttp);
  const sockets = new WebSocketServer({ noServer: true });

  http.on('upgrade', (req, socket, head) => {
    if (req.url !== SOCKET_PATH) {
      socket.destroy();
      return;
    }
    sockets.handleUpgrade(req, socket, head, (ws) => sockets.emit('connection', ws, req));
  });

  sockets.on('connection', (socket) => {
    send(socket, { t: 'welcome', serverTime: Date.now() });
  });

  const heartbeat = startHeartbeat(sockets);

  return {
    http,
    close: () =>
      new Promise((resolve, reject) => {
        clearInterval(heartbeat);
        for (const socket of sockets.clients) socket.terminate();
        sockets.close();
        http.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}
