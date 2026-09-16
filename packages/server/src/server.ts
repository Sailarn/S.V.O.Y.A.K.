import { createServer, type Server } from 'node:http';
import { parseClientMessage, type ServerMessage, SOCKET_PATH } from '@svoyak/protocol';
import { type WebSocket, WebSocketServer } from 'ws';
import { handleHttp } from './http.ts';
import {
  handleChat,
  handleDisconnect,
  handleJoin,
  handleKick,
  handleLeave,
  handleReady,
  handleRemoveRoom,
  handleStart,
} from './rooms/live.ts';

const HEARTBEAT_MS = 15_000;

export interface SvoyakServer {
  readonly http: Server;
  close(): Promise<void>;
}

function send(socket: WebSocket, message: ServerMessage): void {
  socket.send(JSON.stringify(message));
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

    socket.on('message', (raw) => {
      // Everything a browser sends is checked before anything acts on it.
      const message = parseClientMessage(String(raw));
      if (!message) return;

      if (message.t === 'join') handleJoin(socket, message);
      if (message.t === 'start') handleStart(socket);
      if (message.t === 'leave') handleLeave(socket);
      if (message.t === 'remove_room') handleRemoveRoom(socket);
      if (message.t === 'kick') handleKick(socket, message.seat);
      if (message.t === 'ready') handleReady(socket, message.ready);
      if (message.t === 'chat') handleChat(socket, message.text);
    });

    socket.on('close', () => handleDisconnect(socket));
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
