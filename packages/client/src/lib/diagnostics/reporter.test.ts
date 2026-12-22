import type { ClientMessage, ServerMessage } from '@svoyak/protocol';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RTT_EVERY_MS, RTT_REPORT_EVERY_MS, startReporter } from '@/lib/diagnostics/reporter';
import { noteForLog } from '@/lib/diagnostics/screenNotes';
import type { ConnectionState } from '@/net/connectionState';

/** A stand-in for the connection: what is sent, and a way to change its state or speak. */
function fakeConnection() {
  const sent: ClientMessage[] = [];
  const stateListeners = new Set<(state: ConnectionState) => void>();
  const messageListeners = new Set<(message: ServerMessage) => void>();
  const droppedListeners = new Set<(kind: ClientMessage['t']) => void>();
  return {
    sent,
    send: (message: ClientMessage) => sent.push(message),
    subscribe: (listener: (state: ConnectionState) => void) => {
      stateListeners.add(listener);
      return () => stateListeners.delete(listener);
    },
    onMessage: (listener: (message: ServerMessage) => void) => {
      messageListeners.add(listener);
      return () => messageListeners.delete(listener);
    },
    onDropped: (listener: (kind: ClientMessage['t']) => void) => {
      droppedListeners.add(listener);
      return () => droppedListeners.delete(listener);
    },
    drop: (kind: ClientMessage['t']) => {
      for (const listener of droppedListeners) listener(kind);
    },
    become: (status: ConnectionState['status']) => {
      for (const listener of stateListeners) {
        listener({ status, retryIn: 0, serverTime: null, offsetMs: 0 });
      }
    },
    hear: (message: ServerMessage) => {
      for (const listener of messageListeners) listener(message);
    },
  };
}

const JOINED = {
  t: 'joined',
  role: 'player',
  seat: 1,
  token: 'x',
  room: {},
} as unknown as ServerMessage;

function reports(sent: ClientMessage[]) {
  return sent.filter((message) => message.t === 'diag');
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('startReporter', () => {
  it('reports each message the connection dropped, and what the screens note, once in the room', () => {
    const connection = fakeConnection();
    const reporter = startReporter(connection, new EventTarget());

    connection.drop('buzz');
    noteForLog('press', { button: 'buzz', state: 'armed' });
    connection.hear(JOINED);

    expect(reports(connection.sent)).toEqual(
      expect.arrayContaining([
        { t: 'diag', kind: 'dropped', data: { t: 'buzz' } },
        { t: 'diag', kind: 'press', data: { button: 'buzz', state: 'armed' } },
      ]),
    );
    reporter.stop();
  });

  it('holds what it has to say until the screen is in its room', () => {
    const connection = fakeConnection();
    const page = new EventTarget();
    const reporter = startReporter(connection, page);

    connection.become('offline');
    vi.advanceTimersByTime(4_000);
    connection.become('online');
    const beforeJoin = reports(connection.sent).length;
    connection.hear(JOINED);

    expect(beforeJoin).toBe(0);
    expect(reports(connection.sent)).toContainEqual({
      t: 'diag',
      kind: 'reconnected',
      data: { offlineMs: 4_000 },
    });
    reporter.stop();
  });

  it("reports a media file's stall and how long it lasted", () => {
    const connection = fakeConnection();
    const page = new EventTarget();
    const reporter = startReporter(connection, page);
    connection.hear(JOINED);
    const video = Object.assign(new EventTarget(), {
      currentSrc: 'http://table/api/packs/p/media/Video/clip%201.mp4',
    });
    const dispatch = (type: string) => {
      const event = new Event(type);
      Object.defineProperty(event, 'target', { value: video });
      page.dispatchEvent(event);
    };

    dispatch('waiting');
    vi.advanceTimersByTime(1_500);
    dispatch('playing');

    expect(reports(connection.sent)).toContainEqual({
      t: 'diag',
      kind: 'mediaStall',
      data: { file: 'Video/clip 1.mp4', ms: 1_500 },
    });
    reporter.stop();
  });

  it('measures its own round trips and reports them once a minute', () => {
    const connection = fakeConnection();
    const reporter = startReporter(connection, new EventTarget());
    connection.hear(JOINED);

    // Each ping answered 80 ms after it went, until the minute's summary is due.
    vi.advanceTimersByTime(RTT_EVERY_MS);
    for (let pinged = RTT_EVERY_MS; pinged < RTT_REPORT_EVERY_MS; pinged += RTT_EVERY_MS) {
      const ping = connection.sent.findLast((message) => message.t === 'ping');
      if (ping?.t !== 'ping') throw new Error('no ping sent');
      vi.advanceTimersByTime(80);
      connection.hear({ t: 'pong', at: 0, echo: ping.at });
      vi.advanceTimersByTime(RTT_EVERY_MS - 80);
    }

    const rtt = reports(connection.sent).find((report) => report.kind === 'rtt');
    expect(rtt?.data).toEqual(expect.objectContaining({ minMs: 80, maxMs: 80 }));
    reporter.stop();
  });
});
