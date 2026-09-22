import {
  type ClientMessage,
  parseServerMessage,
  type ServerMessage,
  SOCKET_PATH,
} from '@svoyak/protocol';

export type ConnectionStatus = 'connecting' | 'online' | 'offline';

export const RETRY_SECONDS = 5;

export interface ConnectionState {
  status: ConnectionStatus;
  /** Seconds until the next attempt; only meaningful while offline. */
  retryIn: number;
  /** Server clock at the moment of the welcome, kept for the buzzer's offset later. */
  serverTime: number | null;
  /** `serverTime` minus this browser's own clock at that same moment (D-07). Added to
   *  `Date.now()` later, it is this browser's best guess at the server's current clock —
   *  a single sample taken at connect, not a running estimate; the server still clamps
   *  whatever a buzz claims, so a rough guess here costs fairness, never safety. */
  offsetMs: number;
}

type Listener = (state: ConnectionState) => void;
type MessageListener = (message: ServerMessage) => void;

function socketUrl(): string {
  const scheme = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${scheme}//${window.location.host}${SOCKET_PATH}`;
}

/** Keeps one socket to the server open, and counts down out loud while it is gone:
 *  the entry screen says "trying again in N s", which has to be true. */
export class ServerConnection {
  private state: ConnectionState = {
    status: 'connecting',
    retryIn: 0,
    serverTime: null,
    offsetMs: 0,
  };
  private listeners = new Set<Listener>();
  private messageListeners = new Set<MessageListener>();
  private socket: WebSocket | null = null;
  /** Asked for before the socket was ready — sent the moment it is. */
  private pending: ClientMessage[] = [];
  private countdown: ReturnType<typeof setInterval> | null = null;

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

  send(message: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
      return;
    }
    // A page that has only just loaded asks to join before the socket is open. Holding
    // the message is the difference between landing in the room and staring at a form.
    this.pending.push(message);
  }

  connect(): void {
    if (this.socket) return;
    this.clearCountdown();
    this.update({ status: this.state.serverTime === null ? 'connecting' : this.state.status });

    const socket = new WebSocket(socketUrl());
    this.socket = socket;

    socket.addEventListener('open', () => {
      const waiting = this.pending;
      this.pending = [];
      for (const message of waiting) socket.send(JSON.stringify(message));
    });

    socket.addEventListener('message', (event) => {
      const message = parseServerMessage(String(event.data));
      if (!message) return;
      if (message.t === 'welcome') {
        this.update({
          status: 'online',
          retryIn: 0,
          serverTime: message.serverTime,
          offsetMs: message.serverTime - Date.now(),
        });
      }
      for (const listener of this.messageListeners) listener(message);
    });

    socket.addEventListener('close', () => {
      if (this.socket !== socket) return;
      this.socket = null;
      this.update({ status: 'offline' });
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
    this.socket?.close();
    this.socket = null;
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

/** This browser's best guess at the server's current clock — `Date.now()` corrected by
 *  the offset sampled at connect (D-07). Wherever a countdown compares against a
 *  server-issued deadline, this is what it should compare against instead of the raw
 *  local clock, so the same deadline reads the same remaining time on every screen
 *  regardless of that browser's own clock drift. */
export function serverNow(): number {
  return Date.now() + connection.getState().offsetMs;
}
