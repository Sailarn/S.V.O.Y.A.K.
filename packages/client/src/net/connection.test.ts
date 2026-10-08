import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROBE_TIMEOUT_MS, ServerConnection, syncSample } from '@/net/connection';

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
    this.closed = true;
    this.readyState = 3;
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

  it('connects at once when the socket is already gone', () => {
    const { connection, socket } = connectedOnFakeSocket();
    socket.close();
    connection.close();

    connection.checkNow();

    expect(FakeSocket.made).toHaveLength(2);
  });
});
