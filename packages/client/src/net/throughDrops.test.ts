import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConnectionStatus } from '@/net/connectionState';
import { ServerRefusal } from '@/net/serverRefusal';
import { createLoader } from '@/net/throughDrops';

/** A connection the test takes down and brings back. */
function fakeConnection() {
  let status: ConnectionStatus = 'online';
  const listeners = new Set<() => void>();
  return {
    getState: () => ({ status }),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    becomes: (next: ConnectionStatus) => {
      status = next;
      for (const listener of listeners) listener();
    },
    listening: () => listeners.size,
  };
}

const dropped = () => Promise.reject(new TypeError('Failed to fetch'));

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function setUp() {
  const connection = fakeConnection();
  const controller = new AbortController();
  const load = createLoader({ connection, signal: controller.signal });
  return { connection, controller, load };
}

describe('loading through a dropped network', () => {
  it('asks again for what the network dropped, and hands it over', async () => {
    const { load } = setUp();
    const ask = vi.fn(dropped).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    ask.mockResolvedValueOnce('the file' as never);

    const loading = load(ask);
    await vi.advanceTimersByTimeAsync(1_000);

    expect(await loading).toBe('the file');
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('asks once for what the server will not give', async () => {
    const { load } = setUp();
    const ask = vi.fn(() => Promise.reject(new ServerRefusal(404)));

    await expect(load(ask)).rejects.toThrow(ServerRefusal);

    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('asks again when the server itself is in trouble: it may be starting', async () => {
    const { load } = setUp();
    const ask = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new ServerRefusal(502))
      .mockResolvedValueOnce('the file');

    const loading = load(ask);
    await vi.advanceTimersByTimeAsync(1_000);

    expect(await loading).toBe('the file');
  });

  it('waits as long as the connection is away, asking nothing meanwhile', async () => {
    const { connection, load } = setUp();
    const ask = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new TypeError('gone'));
    ask.mockResolvedValue('the file');

    const loading = load(ask);
    connection.becomes('offline');
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    const askedWhileAway = ask.mock.calls.length;
    connection.becomes('online');
    await vi.advanceTimersByTimeAsync(1_000);

    expect(askedWhileAway).toBe(1);
    expect(await loading).toBe('the file');
    expect(connection.listening()).toBe(0);
  });

  it('gives up on a file that never comes though the connection is there', async () => {
    const { load } = setUp();
    const ask = vi.fn(dropped);

    const loading = load(ask).catch(() => 'given up');
    await vi.advanceTimersByTimeAsync(60_000);

    expect(await loading).toBe('given up');
  });

  it('asks once for each file after one given up on, until one comes', async () => {
    const { load } = setUp();
    const first = load(dropped).catch(() => 'given up');
    await vi.advanceTimersByTimeAsync(60_000);
    await first;

    const second = vi.fn(dropped);
    await load(second).catch(() => undefined);
    await load(() => Promise.resolve('here'));
    const third = vi.fn(dropped);
    void load(third).catch(() => undefined);
    await vi.advanceTimersByTimeAsync(1_000);

    expect(second).toHaveBeenCalledTimes(1);
    expect(third).toHaveBeenCalledTimes(2);
  });

  it('passes the gate before every try', async () => {
    const connection = fakeConnection();
    const controller = new AbortController();
    const ready = vi.fn(() => Promise.resolve());
    const load = createLoader({ connection, signal: controller.signal, ready });
    const ask = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new TypeError('gone'));
    ask.mockResolvedValue('the file');

    const loading = load(ask);
    await vi.advanceTimersByTimeAsync(1_000);
    await loading;

    expect(ready).toHaveBeenCalledTimes(2);
  });

  it('stops at once when called off, and listens to nothing after', async () => {
    const { connection, controller, load } = setUp();
    const ask = vi.fn(dropped);

    const loading = load(ask).catch(() => 'called off');
    connection.becomes('offline');
    await vi.advanceTimersByTimeAsync(5_000);
    controller.abort();

    expect(await loading).toBe('called off');
    expect(ask).toHaveBeenCalledTimes(1);
    expect(connection.listening()).toBe(0);
  });
});
