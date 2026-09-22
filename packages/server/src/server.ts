import { createServer, type Server } from 'node:http';
import { parseClientMessage, type ServerMessage, SOCKET_PATH } from '@svoyak/protocol';
import { type WebSocket, WebSocketServer } from 'ws';
import { handleHttp } from './http.ts';
import { expireMedia } from './packs/registry.ts';
import {
  handleArmBuzzers,
  handleBid,
  handleBuzz,
  handleChat,
  handleChooseAnswerer,
  handleContinue,
  handleDisconnect,
  handleGiveUp,
  handleJoin,
  handleJudge,
  handleJudgeSeat,
  handleKick,
  handleLeave,
  handlePassBid,
  handlePick,
  handleReady,
  handleRemoveRoom,
  handleSelectAnswer,
  handleSetStake,
  handleStart,
} from './rooms/live.ts';
import { packsInUse } from './rooms/store.ts';

const HEARTBEAT_MS = 15_000;
const SWEEP_MS = 24 * 60 * 60 * 1000;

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

      // A clock-sync probe (D-55) — never tied to a room, so no presence check, just an
      // immediate echo with the server's own current time.
      if (message.t === 'ping') send(socket, { t: 'pong', at: Date.now(), echo: message.at });
      if (message.t === 'join') handleJoin(socket, message);
      if (message.t === 'start') void handleStart(socket);
      if (message.t === 'leave') handleLeave(socket);
      if (message.t === 'remove_room') handleRemoveRoom(socket);
      if (message.t === 'kick') handleKick(socket, message.seat);
      if (message.t === 'ready') handleReady(socket, message.ready);
      if (message.t === 'chat') handleChat(socket, message.text);
      if (message.t === 'pick') void handlePick(socket, message.themeIndex, message.questionIndex);
      if (message.t === 'choose_answerer') handleChooseAnswerer(socket, message.seat);
      if (message.t === 'bid') handleBid(socket, message.amount);
      if (message.t === 'pass_bid') handlePassBid(socket);
      if (message.t === 'set_stake') handleSetStake(socket, message.amount);
      if (message.t === 'arm_buzzers') handleArmBuzzers(socket);
      if (message.t === 'buzz') handleBuzz(socket, message.at);
      if (message.t === 'judge') void handleJudge(socket, message.correct);
      if (message.t === 'select_answer') void handleSelectAnswer(socket, message.label);
      if (message.t === 'judge_seat') void handleJudgeSeat(socket, message.seat, message.correct);
      if (message.t === 'continue') handleContinue(socket);
      if (message.t === 'give_up') void handleGiveUp(socket);
    });

    socket.on('close', () => handleDisconnect(socket));
  });

  const heartbeat = startHeartbeat(sockets);
  // Packs nobody is playing let go of their media after a fortnight. Once a day is often
  // enough for something measured in days, and the first sweep happens at startup.
  expireMedia(packsInUse());
  const sweep = setInterval(() => expireMedia(packsInUse()), SWEEP_MS);
  sweep.unref();

  return {
    http,
    close: () =>
      new Promise((resolve, reject) => {
        clearInterval(heartbeat);
        clearInterval(sweep);
        for (const socket of sockets.clients) socket.terminate();
        sockets.close();
        http.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}
