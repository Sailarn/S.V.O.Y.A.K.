import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkWhenPageReturns, ServerConnection } from '@/net/connection';
import {
  CONNECT_TIMEOUT_MS,
  HEARTBEAT_MS,
  LONG_AWAY_MS,
  PROBE_TIMEOUT_MS,
  RETRY_SECONDS,
  SILENCE_LIMIT_MS,
} from '@/net/timings';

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

  it('reconnects at once when a socket that was online drops, and counts down only after that fails', () => {
    const { socket } = connectedOnFakeSocket();
    socket.receive({ t: 'welcome', serverTime: 1 });

    socket.close();
    const atOnce = FakeSocket.made.length;
    FakeSocket.made[1]?.close();
    const afterSecondDrop = FakeSocket.made.length;
    vi.advanceTimersByTime(RETRY_SECONDS * 1000 + 1);

    expect(atOnce).toBe(2);
    expect(afterSecondDrop).toBe(2);
    expect(FakeSocket.made).toHaveLength(3);
  });

  it('keeps only a join for when the connection is back — a buzz from back then is dropped', () => {
    const connection = new ServerConnection();
    connection.connect();
    connection.send({ t: 'buzz', at: 1 });
    connection.send({ t: 'join', roomId: 'r', role: 'player', name: 'Петро', pic: null });

    FakeSocket.made[0]?.open();

    expect(FakeSocket.made[0]?.sent.map((raw) => JSON.parse(raw).t)).toEqual(['join']);
  });

  it('tells its listeners of each message it drops, but not of pings or the log’s reports', () => {
    const connection = new ServerConnection();
    const dropped: string[] = [];
    connection.onDropped((kind) => dropped.push(kind));
    connection.connect();

    connection.send({ t: 'buzz', at: 1 });
    connection.send({ t: 'ping', at: 1 });
    connection.send({ t: 'diag', kind: 'rtt', data: {} });
    connection.send({ t: 'pass_question' });

    expect(dropped).toEqual(['buzz', 'pass_question']);
  });

  it('no longer hears a socket it has replaced', () => {
    const { connection, socket: old } = connectedOnFakeSocket();
    const heard: string[] = [];
    connection.onMessage((message) => heard.push(message.t));
    old.receive({ t: 'welcome', serverTime: 1 });
    connection.checkNow();
    vi.advanceTimersByTime(PROBE_TIMEOUT_MS + 1);

    old.receive({ t: 'pong', at: 1, echo: 1 });

    expect(heard).toEqual(['welcome']);
  });

  it('sends one join when the connection is back, however many were asked for offline', () => {
    const connection = new ServerConnection();
    connection.connect();
    for (let ask = 0; ask < 30; ask += 1) {
      connection.send({ t: 'join', roomId: 'r', role: 'player', name: 'Оксана', pic: null });
    }

    FakeSocket.made[0]?.open();

    expect(FakeSocket.made[0]?.sent).toHaveLength(1);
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

describe('back from the background', () => {
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const showPage = (state: 'visible' | 'hidden') => {
    page.visibilityState = state;
    page.dispatchEvent(new Event('visibilitychange'));
  };

  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.made = [];
    vi.stubGlobal('WebSocket', Object.assign(FakeSocket, { CONNECTING: 0, OPEN: 1 }));
    vi.stubGlobal(
      'window',
      Object.assign(new EventTarget(), { location: { protocol: 'http:', host: 'table.local' } }),
    );
    vi.stubGlobal('document', page);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('opens a new socket at once after a long time away, without probing the old one', () => {
    const { connection, socket } = connectedOnFakeSocket();
    const stop = checkWhenPageReturns(connection);

    showPage('hidden');
    vi.advanceTimersByTime(LONG_AWAY_MS);
    showPage('visible');

    expect(socket.closed).toBe(true);
    expect(FakeSocket.made).toHaveLength(2);
    stop();
  });

  it('only probes the socket after a quick look elsewhere', () => {
    const { connection, socket } = connectedOnFakeSocket();
    const stop = checkWhenPageReturns(connection);

    showPage('hidden');
    vi.advanceTimersByTime(1_000);
    showPage('visible');

    expect(socket.closed).toBe(false);
    expect(socket.sent.some((message) => message.includes('"ping"'))).toBe(true);
    stop();
  });
});
