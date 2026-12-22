import {
  type ClientMessage,
  parseServerMessage,
  type ServerMessage,
  SOCKET_PATH,
} from '@svoyak/protocol';
import { ClockSync } from '@/net/clockSync';
import type { ConnectionState } from '@/net/connectionState';
import { Heartbeat } from '@/net/heartbeat';
import { CONNECT_TIMEOUT_MS, LONG_AWAY_MS, PROBE_TIMEOUT_MS, RETRY_SECONDS } from '@/net/timings';

type Listener = (state: ConnectionState) => void;
type MessageListener = (message: ServerMessage) => void;

function socketUrl(): string {
  const scheme = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${scheme}//${window.location.host}${SOCKET_PATH}`;
}

/** Keeps one socket to the server open, and counts down out loud while it is gone:
 *  the entry screen says "trying again in N s", which has to be true. One state machine —
 *  hello, probe, heartbeat, countdown all move the same socket — so it stays whole; the
 *  clock sync and the heartbeat's own timing live beside it. */
export class ServerConnection {
  private state: ConnectionState = {
    status: 'connecting',
    retryIn: 0,
    serverTime: null,
    offsetMs: 0,
  };
  private listeners = new Set<Listener>();
  private messageListeners = new Set<MessageListener>();
  private droppedListeners = new Set<(kind: ClientMessage['t']) => void>();
  private socket: WebSocket | null = null;
  /** Asked for before the socket was ready — sent the moment it is. */
  private pending: ClientMessage[] = [];
  private countdown: ReturnType<typeof setInterval> | null = null;
  /** The server's clock, kept in step for the life of each socket (D-55). */
  private readonly clock = new ClockSync(
    (at) => this.send({ t: 'ping', at }),
    (offsetMs) => this.update({ offsetMs }),
  );
  /** Running while a probe waits for the socket to say anything at all. */
  private probeTimer: ReturnType<typeof setTimeout> | null = null;
  /** Running while a new socket has not said hello yet. */
  private helloTimer: ReturnType<typeof setTimeout> | null = null;
  /** Whether a dropped socket may be reopened at once rather than on the countdown: once
   *  after each time the server said hello. A phone on a patchy network drops a live socket
   *  every few minutes, and the countdown would leave it deaf for 5 s each time; a server that
   *  is really gone fails the one quick try and is then waited on. */
  private retryAtOnce = false;
  /** Running while the connection is up (D-135). */
  private readonly heartbeat = new Heartbeat(
    (at) => this.send({ t: 'ping', at }),
    () => this.replaceSocket(),
  );

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  getState = (): ConnectionState => this.state;

  /** Everything the server says, after it has been checked against the protocol. */
  onMessage(listener: MessageListener): () => void {
    this.messageListeners.add(listener);
    return () => this.messageListeners.delete(listener);
  }

  /** Each message the screen could not send because its connection was not open — its
   *  kind only, for the diagnostics log (D-223). Pings and the log's own reports are left out. */
  onDropped(listener: (kind: ClientMessage['t']) => void): () => void {
    this.droppedListeners.add(listener);
    return () => this.droppedListeners.delete(listener);
  }

  send(message: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
      return;
    }
    // A page that has only just loaded asks to join before the socket is open. Holding
    // the message is the difference between landing in the room and staring at a form.
    // Nothing else is held: a buzz or a pick from while the connection was down would land
    // long after its moment, and the room is rejoined on its own.
    // Only the latest join is held: a phone offline for minutes asks again and again, and
    // the server needs to hear it once.
    if (message.t === 'join') this.pending = [message];
    else if (message.t !== 'ping' && message.t !== 'diag') {
      for (const listener of this.droppedListeners) listener(message.t);
    }
  }

  connect(): void {
    if (this.socket) return;
    this.clearCountdown();
    this.update({ status: this.state.serverTime === null ? 'connecting' : this.state.status });

    const socket = new WebSocket(socketUrl());
    this.socket = socket;
    this.clearHello();
    this.helloTimer = setTimeout(() => {
      this.helloTimer = null;
      if (this.socket === socket) socket.close();
    }, CONNECT_TIMEOUT_MS);

    socket.addEventListener('open', () => {
      const waiting = this.pending;
      this.pending = [];
      for (const message of waiting) socket.send(JSON.stringify(message));
    });

    socket.addEventListener('message', (event) => {
      // A socket already replaced can still deliver: its patches would mix with the new
      // one's (D-223). Only the current socket is heard.
      if (this.socket !== socket) return;
      this.clearProbe();
      this.heartbeat.heard();
      const message = parseServerMessage(String(event.data));
      if (!message) return;
      if (message.t === 'welcome') {
        this.clearHello();
        this.retryAtOnce = true;
        this.update({
          status: 'online',
          retryIn: 0,
          serverTime: message.serverTime,
          offsetMs: message.serverTime - Date.now(),
        });
        // The welcome's own offset is only ever a rough starting guess — a real burst,
        // round-trip corrected, starts right behind it and keeps re-running from here on.
        this.clock.start();
        this.heartbeat.start();
      }
      if (message.t === 'pong') this.clock.onPong(message.at, message.echo);
      for (const listener of this.messageListeners) listener(message);
    });

    socket.addEventListener('close', () => {
      if (this.socket !== socket) return;
      this.clearHello();
      this.socket = null;
      this.clock.stop();
      this.heartbeat.stop();
      this.update({ status: 'offline' });
      if (this.retryAtOnce) {
        this.retryAtOnce = false;
        this.connect();
        return;
      }
      this.startCountdown();
    });

    socket.addEventListener('error', () => socket.close());
  }

  /** "Try now" — skip the rest of the countdown. */
  retryNow(): void {
    this.clearCountdown();
    this.connect();
  }

  close(): void {
    this.clearCountdown();
    this.clock.stop();
    this.heartbeat.stop();
    this.clearProbe();
    this.clearHello();
    this.socket?.close();
    this.socket = null;
  }

  /** The page is back in front, or the network is (D-116): makes sure the socket is alive
   *  now, rather than leaving it to the retry countdown or the next clock sync. A socket
   *  that is gone is reopened at once; an open one must answer a ping in time or is
   *  replaced. */
  checkNow(): void {
    const socket = this.socket;
    if (!socket) {
      this.retryNow();
      return;
    }
    if (socket.readyState === WebSocket.CONNECTING || this.probeTimer !== null) return;
    if (socket.readyState !== WebSocket.OPEN) {
      this.replaceSocket();
      return;
    }
    this.probeTimer = setTimeout(() => {
      this.probeTimer = null;
      this.replaceSocket();
    }, PROBE_TIMEOUT_MS);
    socket.send(JSON.stringify({ t: 'ping', at: Date.now() } satisfies ClientMessage));
  }

  /** The page is back after long enough in the background that its socket is all but
   *  certainly dead — a locked phone's always is: a new one is opened at once, rather than
   *  waiting out a probe of the old one (D-178). */
  renew(): void {
    if (!this.socket) {
      this.retryNow();
      return;
    }
    if (this.socket.readyState === WebSocket.CONNECTING) return;
    this.replaceSocket();
  }

  /** Drops a socket that can't be trusted and opens a new one straight away. Forgotten
   *  first, so its late close event is not taken for the new one's. Said out loud as going
   *  offline, as a socket closing would be: the server knows a new socket as nobody, and the
   *  room asks to be let in again only on the way back online. */
  private replaceSocket(): void {
    const dead = this.socket;
    this.socket = null;
    this.clock.stop();
    this.heartbeat.stop();
    this.clearProbe();
    dead?.close();
    this.update({ status: 'offline' });
    this.connect();
  }

  private clearHello(): void {
    if (this.helloTimer !== null) clearTimeout(this.helloTimer);
    this.helloTimer = null;
  }

  private clearProbe(): void {
    if (this.probeTimer !== null) clearTimeout(this.probeTimer);
    this.probeTimer = null;
  }

  private startCountdown(): void {
    this.update({ retryIn: RETRY_SECONDS });
    this.countdown = setInterval(() => {
      const next = this.state.retryIn - 1;
      if (next <= 0) {
        this.clearCountdown();
        this.connect();
        return;
      }
      this.update({ retryIn: next });
    }, 1000);
  }

  private clearCountdown(): void {
    if (this.countdown !== null) clearInterval(this.countdown);
    this.countdown = null;
  }

  private update(patch: Partial<ConnectionState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener(this.state);
  }
}

export const connection = new ServerConnection();

/** Checks the connection whenever the page comes back to the front or the device's
 *  network comes back. Returns what stops it. */
export function checkWhenPageReturns(target: ServerConnection): () => void {
  let hiddenAt: number | null = null;
  const check = () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt ??= Date.now();
      return;
    }
    const awayMs = hiddenAt === null ? 0 : Date.now() - hiddenAt;
    hiddenAt = null;
    if (awayMs >= LONG_AWAY_MS) target.renew();
    else target.checkNow();
  };
  document.addEventListener('visibilitychange', check);
  window.addEventListener('pageshow', check);
  window.addEventListener('online', check);
  return () => {
    document.removeEventListener('visibilitychange', check);
    window.removeEventListener('pageshow', check);
    window.removeEventListener('online', check);
  };
}

/** This browser's best guess at the server's current clock — `Date.now()` corrected by
 *  the running offset estimate (D-07, D-55). Wherever a countdown compares against a
 *  server-issued deadline, this is what it should compare against instead of the raw
 *  local clock, so the same deadline reads the same remaining time on every screen
 *  regardless of that browser's own clock drift. */
export function serverNow(): number {
  return Date.now() + connection.getState().offsetMs;
}
