import { parseServerMessage, SOCKET_PATH } from '@svoyak/protocol';

export type ConnectionStatus = 'connecting' | 'online' | 'offline';

export const RETRY_SECONDS = 5;

export interface ConnectionState {
  status: ConnectionStatus;
  /** Seconds until the next attempt; only meaningful while offline. */
  retryIn: number;
  /** Server clock at the moment of the welcome, kept for the buzzer's offset later. */
  serverTime: number | null;
}

type Listener = (state: ConnectionState) => void;

function socketUrl(): string {
  const scheme = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${scheme}//${window.location.host}${SOCKET_PATH}`;
}

/** Keeps one socket to the server open, and counts down out loud while it is gone:
 *  the entry screen says "trying again in N s", which has to be true. */
export class ServerConnection {
  private state: ConnectionState = { status: 'connecting', retryIn: 0, serverTime: null };
  private listeners = new Set<Listener>();
  private socket: WebSocket | null = null;
  private countdown: ReturnType<typeof setInterval> | null = null;

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  getState = (): ConnectionState => this.state;

  connect(): void {
    if (this.socket) return;
    this.clearCountdown();
    this.update({ status: this.state.serverTime === null ? 'connecting' : this.state.status });

    const socket = new WebSocket(socketUrl());
    this.socket = socket;

    socket.addEventListener('message', (event) => {
      const message = parseServerMessage(String(event.data));
      if (message?.t === 'welcome') {
        this.update({ status: 'online', retryIn: 0, serverTime: message.serverTime });
      }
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
