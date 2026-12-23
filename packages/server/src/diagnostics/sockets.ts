import type { IncomingMessage } from 'node:http';
import type { Socket } from 'node:net';
import { DiagnosticReport } from '@svoyak/protocol';
import type { WebSocket, WebSocketServer } from 'ws';
import { present } from '../rooms/live/session.ts';
import { sentViewStamp } from '../rooms/live/viewSync.ts';
import { playerIdOf } from '../rooms/members.ts';
import { roomById } from '../rooms/store.ts';
import { browserOf } from './browser.ts';
import { byteSize } from './bytes.ts';
import { clocksOf } from './flow.ts';
import { moveNote } from './moves.ts';
import { viewStep } from './viewStep.ts';
import type { RoomLogs } from './writer.ts';

/** How much of a browser's description the log keeps. */
const AGENT_KEPT = 200;

/** Who is on a socket, as the log names them: by the id that stays theirs, and the name and
 *  seat as they are at the moment of the line — a rename shows from the next line on. */
export interface Who {
  player: string;
  name: string;
  role: string;
  seat: number | null;
}

/** One connection's own counts, since it opened and since the last time they were read. */
export interface Screen {
  id: number;
  openedAt: number;
  roomId: string | null;
  /** Who it was the last time it could be read: kept for the line its closing writes, when
   *  the game has already let it go. */
  who: Who | null;
  /** Who is on it now, read afresh for every line, with the browser it comes from. */
  whoNow: () => (Who & { browser: string | null }) | null;
  /** The browser it comes from, as its media requests name it too. */
  browser: string | null;
  /** What the browser says it is — a phone's app, a desktop's incognito window. */
  agent: string;
  wire: Socket;
  messagesIn: number;
  messagesOut: number;
  /** The messages' own bytes, as the game wrote them — uncompressed, and nothing else that
   *  may share the connection's socket (behind Vite's proxy, the page's media does). */
  bytesIn: number;
  bytesOut: number;
  /** What the counts were the last time `sinceLast` read them. */
  last: Counts;
}

type Counts = Pick<Screen, 'messagesIn' | 'messagesOut' | 'bytesIn' | 'bytesOut'> & {
  wireIn: number;
  wireOut: number;
};

function whoIs(socket: WebSocket): { roomId: string; who: Who } | null {
  const presence = present.get(socket);
  if (!presence) return null;
  const member = roomById(presence.roomId)?.members.find((each) => each.token === presence.token);
  return {
    roomId: presence.roomId,
    who: {
      player: member ? playerIdOf(member) : '',
      name: member?.name ?? '',
      role: presence.role,
      seat: member?.seat ?? null,
    },
  };
}

function countsOf(screen: Screen): Counts {
  return {
    wireIn: screen.wire.bytesRead,
    wireOut: screen.wire.bytesWritten,
    messagesIn: screen.messagesIn,
    messagesOut: screen.messagesOut,
    bytesIn: screen.bytesIn,
    bytesOut: screen.bytesOut,
  };
}

/** How a screen's traffic moved since it was last read (D-137): the bytes on the wire —
 *  compressed, as the tunnel carries them — the messages either way, and their own bytes. */
export function sinceLast(screen: Screen): Counts {
  const now = countsOf(screen);
  const moved = Object.fromEntries(
    Object.entries(now).map(([name, count]) => [name, count - screen.last[name as keyof Counts]]),
  ) as Counts;
  screen.last = now;
  return moved;
}

/** Watches every connection on its own, beside the game's handlers (D-137): who it is once
 *  it has joined, what it sends and is sent, how a buzz's claimed moment compares with its
 *  arrival, what the screen reports about itself, and how the connection ended. Hands back
 *  the open connections, for the room summaries. */
export function watchSockets(sockets: WebSocketServer, logs: RoomLogs): Set<Screen> {
  const screens = new Set<Screen>();
  let counter = 0;

  sockets.on('connection', (socket: WebSocket, request: IncomingMessage) => {
    try {
      counter += 1;
      const wire = request.socket;
      const screen: Screen = {
        id: counter,
        openedAt: Date.now(),
        roomId: null,
        who: null,
        whoNow: () => {
          screen.who = whoIs(socket)?.who ?? screen.who;
          return screen.who ? { ...screen.who, browser: screen.browser } : null;
        },
        browser: browserOf(request.headers.cookie),
        agent: (request.headers['user-agent'] ?? '').slice(0, AGENT_KEPT),
        wire,
        messagesIn: 0,
        messagesOut: 0,
        bytesIn: 0,
        bytesOut: 0,
        last: {
          wireIn: wire.bytesRead,
          wireOut: wire.bytesWritten,
          messagesIn: 0,
          messagesOut: 0,
          bytesIn: 0,
          bytesOut: 0,
        },
      };
      screens.add(screen);

      const send = socket.send.bind(socket) as (...args: unknown[]) => void;
      Object.assign(socket, {
        send: (...args: unknown[]) => {
          screen.messagesOut += 1;
          screen.bytesOut += byteSize(args[0]);
          send(...args);
        },
      });

      const identify = () => {
        const known = whoIs(socket);
        if (!known || known.roomId === screen.roomId) return;
        screen.roomId = known.roomId;
        screen.who = known.who;
        logs.note(known.roomId, {
          kind: 'connection',
          event: 'joined',
          screen: screen.id,
          browser: screen.browser,
          agent: screen.agent,
          ...known.who,
        });
      };

      socket.on('message', (raw) => {
        try {
          screen.messagesIn += 1;
          screen.bytesIn += byteSize(raw);
          const receivedAt = Date.now();
          const message: unknown = JSON.parse(String(raw));
          // The clocks as they stood when the move came in, before the game acted on it.
          const clocks = screen.roomId ? clocksOf(roomById(screen.roomId), receivedAt) : {};
          // After the game's own handler: a join has made its presence by then.
          setImmediate(() => {
            try {
              identify();
              noteMessage(message, receivedAt);
              noteMove(message, clocks, byteSize(raw));
            } catch {
              // The log never gets in the game's way.
            }
          });
        } catch {
          // Not JSON: the game's own handler ignores it too.
        }
      });

      const noteMove = (message: unknown, clocks: ReturnType<typeof clocksOf>, bytes: number) => {
        if (!screen.roomId || typeof message !== 'object' || message === null) return;
        const note = moveNote(message, { who: screen.whoNow(), clocks, bytes });
        if (note) logs.note(screen.roomId, note);
      };

      const noteMessage = (message: unknown, receivedAt: number) => {
        if (!screen.roomId || typeof message !== 'object' || message === null) return;
        const { t, at, hidden } = message as { t?: unknown; at?: unknown; hidden?: unknown };
        // A pass, and an app going to the background and back: whether a press reached the
        // server at all is the first question about one that "did nothing".
        if (t === 'pass_question') logs.note(screen.roomId, { kind: 'pass', ...screen.whoNow() });
        if (t === 'presence' && typeof hidden === 'boolean') {
          logs.note(screen.roomId, { kind: 'presence', hidden, ...screen.whoNow() });
        }
        if (t === 'buzz' && typeof at === 'number') {
          logs.note(screen.roomId, {
            kind: 'buzz',
            ...screen.whoNow(),
            claimedAt: at,
            receivedAt,
            lagMs: receivedAt - at,
          });
        }
        const report = DiagnosticReport.safeParse(message);
        if (report.success) {
          logs.note(screen.roomId, {
            kind: 'screen',
            report: report.data.kind,
            ...screen.whoNow(),
            ...report.data.data,
            ...viewStep(report.data.data, sentViewStamp(socket)),
          });
        }
      };

      socket.on('close', (code, reason) => {
        try {
          screens.delete(screen);
          if (!screen.roomId) return;
          logs.note(screen.roomId, {
            kind: 'connection',
            event: 'closed',
            screen: screen.id,
            ...screen.whoNow(),
            code,
            reason: String(reason),
            seconds: Math.round((Date.now() - screen.openedAt) / 1000),
            ...countsOf(screen),
          });
        } catch {
          // As above.
        }
      });
    } catch {
      // As above.
    }
  });

  return screens;
}
