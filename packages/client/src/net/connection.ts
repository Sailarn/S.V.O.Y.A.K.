import {
  type ClientMessage,
  parseServerMessage,
  type ServerMessage,
  SOCKET_PATH,
} from '@svoyak/protocol';

export type ConnectionStatus = 'connecting' | 'online' | 'offline';

export const RETRY_SECONDS = 5;

/** How many round trips one clock-sync burst samples, keeping only the one with the
 *  lowest round-trip time (D-55) — a single sample is exactly what made the old
 *  `welcome`-only offset visibly disagree between browsers on different network paths. */
const SYNC_SAMPLES = 5;
/** A short pause between one round trip finishing and the next one starting, within a
 *  burst — spread out just enough to sample genuinely different moments rather than
 *  hammering the socket. */
const SYNC_SAMPLE_GAP_MS = 150;
/** A round trip that takes longer than this is a lost cause for this sample, not worth
 *  waiting on — move on to the next one rather than stalling the whole burst. */
const PING_TIMEOUT_MS = 2_000;
/** How often a whole new burst re-runs for the life of a connection, so drift and a
 *  network path whose latency changes mid-session both get corrected, not just guessed
 *  once at connect. */
const RESYNC_INTERVAL_MS = 45_000;
/** How long a socket has to answer when the page comes back to the front (D-116). A phone
 *  freezes a page in the background, and its socket can read open while it is dead; one
 *  that says nothing in this time is replaced at once. */
export const PROBE_TIMEOUT_MS = 2_500;
/** How long a new socket has to say hello. A phone waking up can leave one connecting for
 *  minutes; given up on, it goes the way of any dropped socket — the countdown, then again. */
export const CONNECT_TIMEOUT_MS = 10_000;
/** How often a connection that is up asks the server for a sign of life. */
export const HEARTBEAT_MS = 10_000;
/** How long a ping may go unanswered — the server saying nothing at all since — before its
 *  socket is taken for dead and replaced (D-135). A phone in front can lose its socket
 *  without ever being told — a mesh handing it to another router — and would otherwise sit
 *  "online", hearing nothing, until the browser gave up minutes later. A live server answers
 *  in milliseconds, through a busy tunnel too. */
export const SILENCE_LIMIT_MS = 15_000;

export interface ConnectionState {
  status: ConnectionStatus;
  /** Seconds until the next attempt; only meaningful while offline. */
  retryIn: number;
  /** Server clock at the moment of the welcome, kept for reference. */
  serverTime: number | null;
  /** This browser's best current guess at the gap between its own clock and the
   *  server's (D-07, refined by D-55): add it to `Date.now()` to estimate the server's
   *  clock right now. Seeded from the `welcome` message, then replaced by whichever
   *  `ping`/`pong` round trip had the lowest latency in each periodic sync burst — never
   *  trusted for anything the server itself does not also clamp or verify; a bad guess
   *  here costs fairness and a countdown's own accuracy, never safety. */
  offsetMs: number;
}

type Listener = (state: ConnectionState) => void;
type MessageListener = (message: ServerMessage) => void;

function socketUrl(): string {
  const scheme = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${scheme}//${window.location.host}${SOCKET_PATH}`;
}

/** One clock-sync round trip's own estimate (D-55): the server's clock, roughly, at the
 *  trip's own midpoint, minus this browser's clock at that same midpoint — the classic
 *  NTP halving, assuming the trip's latency is roughly symmetric in both directions —
 *  alongside how long the round trip itself took, so the caller can prefer whichever
 *  sample is least likely to have been slowed by a congested moment. */
export function syncSample(
  sentAt: number,
  serverAt: number,
  receivedAt: number,
): { offset: number; rtt: number } {
  return { offset: serverAt - (sentAt + receivedAt) / 2, rtt: receivedAt - sentAt };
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
  /** This burst's own best sample so far (lowest RTT wins), and how many round trips are
   *  still owed before it is applied and the next burst is scheduled. */
  private syncBest: { offset: number; rtt: number } | null = null;
  private syncSamplesLeft = 0;
  /** The send time of whichever `ping` is still awaiting its `pong` — `Pong.echo` is
   *  matched against this rather than assumed to arrive in order. */
  private pendingPingAt: number | null = null;
  private pingTimeout: ReturnType<typeof setTimeout> | null = null;
  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  /** Running while a probe waits for the socket to say anything at all. */
  private probeTimer: ReturnType<typeof setTimeout> | null = null;
  /** Running while a new socket has not said hello yet. */
  private helloTimer: ReturnType<typeof setTimeout> | null = null;
  /** Running while the connection is up: the heartbeat (D-135). */
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  /** When the oldest ping the server has not answered yet — nor said anything since — was
   *  sent. Silence is counted from there, never from the last thing heard: a hidden page's
   *  timers can be held back a minute, and a quiet minute is not a dead socket. */
  private unansweredSince: number | null = null;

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
    // Nothing else is held: a buzz or a pick from while the connection was down would land
    // long after its moment, and the room is rejoined on its own.
    if (message.t === 'join') this.pending.push(message);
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
      this.clearProbe();
      this.unansweredSince = null;
      const message = parseServerMessage(String(event.data));
      if (!message) return;
      if (message.t === 'welcome') {
        this.clearHello();
        this.update({
          status: 'online',
          retryIn: 0,
          serverTime: message.serverTime,
          offsetMs: message.serverTime - Date.now(),
        });
        // The welcome's own offset is only ever a rough starting guess — a real burst,
        // round-trip corrected, starts right behind it and keeps re-running from here on.
        this.startSync();
        this.startHeartbeat();
      }
      if (message.t === 'pong') this.onPong(message.at, message.echo);
      for (const listener of this.messageListeners) listener(message);
    });

    socket.addEventListener('close', () => {
      if (this.socket !== socket) return;
      this.clearHello();
      this.socket = null;
      this.stopSync();
      this.stopHeartbeat();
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
    this.stopSync();
    this.stopHeartbeat();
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

  /** Drops a socket that can't be trusted and opens a new one straight away. Forgotten
   *  first, so its late close event is not taken for the new one's. Said out loud as going
   *  offline, as a socket closing would be: the server knows a new socket as nobody, and the
   *  room asks to be let in again only on the way back online. */
  private replaceSocket(): void {
    const dead = this.socket;
    this.socket = null;
    this.stopSync();
    this.stopHeartbeat();
    this.clearProbe();
    dead?.close();
    this.update({ status: 'offline' });
    this.connect();
  }

  /** Asks for a sign of life every beat, and replaces the socket once a ping has gone
   *  unanswered for too long (D-135). */
  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.unansweredSince = null;
    this.heartbeat = setInterval(() => {
      const now = Date.now();
      if (this.unansweredSince !== null && now - this.unansweredSince > SILENCE_LIMIT_MS) {
        this.replaceSocket();
        return;
      }
      this.unansweredSince ??= now;
      this.send({ t: 'ping', at: now });
    }, HEARTBEAT_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeat !== null) clearInterval(this.heartbeat);
    this.heartbeat = null;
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

  /** Starts one clock-sync burst (D-55): `SYNC_SAMPLES` round trips, applying whichever
   *  had the lowest latency once they are all in (or given up on), then scheduling the
   *  next burst — a running estimate for the life of the connection, not one guess. */
  private startSync(): void {
    this.syncBest = null;
    this.syncSamplesLeft = SYNC_SAMPLES;
    this.continueSync();
  }

  /** Sends the burst's next ping, or — once `syncSamplesLeft` is spent — applies whichever
   *  sample won and schedules the next burst. Either the next step in the burst or the
   *  step that ends it; never just "send one more ping". */
  private continueSync(): void {
    if (this.syncTimer !== null) clearTimeout(this.syncTimer);
    if (this.syncSamplesLeft <= 0) {
      if (this.syncBest) this.update({ offsetMs: this.syncBest.offset });
      this.syncTimer = setTimeout(() => this.startSync(), RESYNC_INTERVAL_MS);
      return;
    }

    this.syncSamplesLeft -= 1;
    const sentAt = Date.now();
    this.pendingPingAt = sentAt;
    this.send({ t: 'ping', at: sentAt });

    if (this.pingTimeout !== null) clearTimeout(this.pingTimeout);
    this.pingTimeout = setTimeout(() => {
      // This one round trip is a lost cause — move on rather than stall the whole burst
      // on a single dropped or unusually slow reply.
      this.pendingPingAt = null;
      this.continueSync();
    }, PING_TIMEOUT_MS);
  }

  private onPong(serverAt: number, echo: number): void {
    if (this.pendingPingAt === null || echo !== this.pendingPingAt) return;
    if (this.pingTimeout !== null) clearTimeout(this.pingTimeout);
    this.pendingPingAt = null;

    const sample = syncSample(echo, serverAt, Date.now());
    if (!this.syncBest || sample.rtt < this.syncBest.rtt) this.syncBest = sample;
    this.syncTimer = setTimeout(() => this.continueSync(), SYNC_SAMPLE_GAP_MS);
  }

  private stopSync(): void {
    if (this.syncTimer !== null) clearTimeout(this.syncTimer);
    if (this.pingTimeout !== null) clearTimeout(this.pingTimeout);
    this.syncTimer = null;
    this.pingTimeout = null;
    this.pendingPingAt = null;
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
  const check = () => {
    if (document.visibilityState === 'visible') target.checkNow();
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
