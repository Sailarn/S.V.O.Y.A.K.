import type { AddressInfo } from 'node:net';
import { HEALTH_PATH, HealthResponse, parseServerMessage, SOCKET_PATH } from '@svoyak/protocol';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createSvoyakServer, type SvoyakServer } from './server.ts';

describe('server', () => {
  let server: SvoyakServer;
  let base: string;

  beforeEach(async () => {
    server = createSvoyakServer();
    await new Promise<void>((resolve) => server.http.listen(0, '127.0.0.1', resolve));
    const { port } = server.http.address() as AddressInfo;
    base = `127.0.0.1:${port}`;
  });

  afterEach(() => server.close());

  it('answers the health check', async () => {
    const response = await fetch(`http://${base}${HEALTH_PATH}`);
    expect(response.status).toBe(200);
    expect(HealthResponse.safeParse(await response.json()).success).toBe(true);
  });

  it('greets every socket with a welcome', async () => {
    const socket = new WebSocket(`ws://${base}${SOCKET_PATH}`);
    const raw = await new Promise<string>((resolve) =>
      socket.once('message', (data) => resolve(String(data))),
    );
    socket.close();
    expect(parseServerMessage(raw)?.t).toBe('welcome');
  });

  it('refuses sockets on other paths', async () => {
    const socket = new WebSocket(`ws://${base}/elsewhere`);
    await new Promise<void>((resolve) => socket.once('error', () => resolve()));
    expect(socket.readyState).not.toBe(WebSocket.OPEN);
  });
});
