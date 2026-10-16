import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONNECT_TIMEOUT_MS,
  HEARTBEAT_MS,
  PROBE_TIMEOUT_MS,
  RETRY_SECONDS,
  ServerConnection,
  SILENCE_LIMIT_MS,
  syncSample,
} from '@/net/connection';

describe('syncSample', () => {
  it('reads zero offset and zero RTT for an instant, perfectly synced round trip', () => {
    expect(syncSample(1_000, 1_000, 1_000)).toEqual({ offset: 0, rtt: 0 });
  });

  it('estimates the offset as the server time minus the round trip midpoint', () => {
    // Sent at 1_000, the server answers at 1_100 of its own clock, received at 1_040 —
    // the midpoint of the trip is (1_000 + 1_040) / 2 = 1_020, so the server reads 80
    // ahead of this browser at that instant.
    expect(syncSample(1_000, 1_100, 1_040)).toEqual({ offset: 80, rtt: 40 });
  });

  it('reads a negative offset when the server clock trails the local one', () => {
    expect(syncSample(1_000, 900, 1_020)).toEqual({ offset: -110, rtt: 20 });
  });

  it('reports the round trip time as received minus sent, regardless of the offset', () => {
    expect(syncSample(5_000, 5_500, 5_250).rtt).toBe(250);
  });
});

/** A stand-in for the browser's socket: records what is sent, and lets a test open it or
 *  have the server speak. */
class FakeSocket {
  static made: FakeSocket[] = [];
  readyState = 0;
  sent: string[] = [];
  closed = false;
  private handlers = new Map<string, ((event: { data?: string }) => void)[]>();

  constructor() {
    FakeSocket.made.push(this);
  }

  addEventListener(type: string, handler: (event: { data?: string }) => void): void {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), handler]);
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.readyState = 3;
    // As a browser's socket does: closing it says so.
    for (const handler of this.handlers.get('close') ?? []) handler({});
  }

  open(): void {
    this.readyState = 1;
    for (const handler of this.handlers.get('open') ?? []) handler({});
  }

  receive(message: object): void {
    for (const handler of this.handlers.get('message') ?? []) {
      handler({ data: JSON.stringify(message) });
    }
  }
}

function connectedOnFakeSocket(): { connection: ServerConnection; socket: FakeSocket } {
  const connection = new ServerConnection();
  connection.connect();
  const socket = FakeSocket.made[0];
  if (!socket) throw new Error('no socket was opened');
  socket.open();
  return { connection, socket };
}

describe('ServerConnection.checkNow', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.made = [];
    vi.stubGlobal('WebSocket', Object.assign(FakeSocket, { CONNECTING: 0, OPEN: 1 }));
    vi.stubGlobal('window', { location: { protocol: 'http:', host: 'table.local' } });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('keeps a socket that answers the probe', () => {
    const { connection, socket } = connectedOnFakeSocket();

    connection.checkNow();
    socket.receive({ t: 'pong', at: 1, echo: 0 });
    vi.advanceTimersByTime(PROBE_TIMEOUT_MS + 1);

    expect(FakeSocket.made).toHaveLength(1);
    expect(socket.closed).toBe(false);
  });

  it('replaces a socket that stays silent, without waiting for the retry countdown', () => {
    const { connection, socket } = connectedOnFakeSocket();

    connection.checkNow();
    vi.advanceTimersByTime(PROBE_TIMEOUT_MS + 1);

    expect(socket.closed).toBe(true);
    expect(FakeSocket.made).toHaveLength(2);
  });

  it('says it went offline when it replaces a silent socket, so the room is asked for again', () => {
    const { connection, socket } = connectedOnFakeSocket();
    socket.receive({ t: 'welcome', serverTime: 1 });
    const seen: string[] = [];
    connection.subscribe((state) => seen.push(state.status));

    connection.checkNow();
    vi.advanceTimersByTime(PROBE_TIMEOUT_MS + 1);
    const replacement = FakeSocket.made[1];
    replacement?.open();
    replacement?.receive({ t: 'welcome', serverTime: 2 });

    const changes = seen.filter((status, index) => status !== seen[index - 1]);
    expect(changes).toEqual(['online', 'offline', 'online']);
  });

  it('gives up on a connection that never says hello, and tries again on the countdown', () => {
    const connection = new ServerConnection();
    connection.connect();
    const stuck = FakeSocket.made[0];

    vi.advanceTimersByTime(CONNECT_TIMEOUT_MS + 1);
    const status = connection.getState().status;
    vi.advanceTimersByTime(RETRY_SECONDS * 1000 + 1);

    expect(stuck?.closed).toBe(true);
    expect(status).toBe('offline');
    expect(FakeSocket.made).toHaveLength(2);
  });

  it('keeps only a join for when the connection is back — a buzz from back then is dropped', () => {
    const connection = new ServerConnection();
    connection.connect();
    connection.send({ t: 'buzz', at: 1 });
    connection.send({ t: 'join', roomId: 'r', role: 'player', name: 'Петро', pic: null });

    FakeSocket.made[0]?.open();

    expect(FakeSocket.made[0]?.sent.map((raw) => JSON.parse(raw).t)).toEqual(['join']);
  });

  it('connects at once when the socket is already gone', () => {
    const { connection, socket } = connectedOnFakeSocket();
    socket.close();
    connection.close();

    connection.checkNow();

    expect(FakeSocket.made).toHaveLength(2);
  });

  it('replaces a socket that goes silent while the page stays in front', () => {
    const { socket } = connectedOnFakeSocket();
    socket.receive({ t: 'welcome', serverTime: 1 });

    vi.advanceTimersByTime(SILENCE_LIMIT_MS + 2 * HEARTBEAT_MS);

    expect(socket.closed).toBe(true);
    expect(FakeSocket.made).toHaveLength(2);
  });

  it('keeps a socket the server goes on answering, however long the game', () => {
    const { socket } = connectedOnFakeSocket();
    socket.receive({ t: 'welcome', serverTime: 1 });

    for (let beat = 0; beat < 12; beat += 1) {
      vi.advanceTimersByTime(HEARTBEAT_MS);
      socket.receive({ t: 'pong', at: 1, echo: 0 });
    }

    expect(socket.closed).toBe(false);
    expect(FakeSocket.made).toHaveLength(1);
  });

  it("keeps a socket that answered, however late a hidden page's slowed timer comes round", () => {
    const { socket } = connectedOnFakeSocket();
    socket.receive({ t: 'welcome', serverTime: 1 });
    vi.advanceTimersByTime(HEARTBEAT_MS);
    socket.receive({ t: 'pong', at: 1, echo: 0 });

    // A hidden page's timers held back a whole minute; the server had nothing to say.
    vi.setSystemTime(Date.now() + 60_000);
    vi.advanceTimersByTime(HEARTBEAT_MS);

    expect(socket.closed).toBe(false);
    expect(FakeSocket.made).toHaveLength(1);
  });
});
