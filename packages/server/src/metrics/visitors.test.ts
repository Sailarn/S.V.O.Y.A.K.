import { mkdtempSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket, WebSocketServer } from 'ws';
import { devicesSince } from './deviceHistory.ts';
import { closeHistory } from './history.ts';
import { devicesNow, liveConnections, watchVisitors } from './visitors.ts';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

let http: Server;
let sockets: WebSocketServer;

beforeEach(async () => {
  process.env.SVOYAK_DATA_DIR = mkdtempSync(join(tmpdir(), 'svoyak-devices-'));
  http = createServer();
  sockets = new WebSocketServer({ server: http });
  watchVisitors(sockets);
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
});

afterEach(async () => {
  for (const client of sockets.clients) client.terminate();
  await new Promise((resolve) => sockets.close(resolve));
  await new Promise((resolve) => http.close(resolve));
  closeHistory();
});

async function connect(agent: string): Promise<WebSocket> {
  const { port } = http.address() as AddressInfo;
  const socket = new WebSocket(`ws://127.0.0.1:${port}`, { headers: { 'user-agent': agent } });
  await new Promise((resolve) => socket.once('open', resolve));
  return socket;
}

describe('watchVisitors', () => {
  it('counts open connections by system and browser, and every one in the history', async () => {
    const before = Date.now();
    const socket = await connect(IPHONE_SAFARI);
    await connect(IPHONE_SAFARI);

    expect(devicesNow().systems).toEqual([{ name: 'iPhone', count: 2 }]);
    expect(devicesSince(before).browsers).toEqual([{ name: 'Safari', count: 2 }]);
    expect(liveConnections()[0]).toMatchObject({ address: '127.0.0.1', system: 'iPhone' });

    socket.close();

    await vi.waitFor(() => expect(devicesNow().systems).toEqual([{ name: 'iPhone', count: 1 }]));
  });
});
