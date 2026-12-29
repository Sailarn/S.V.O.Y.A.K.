import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { get, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HEALTH_PATH, HealthResponse, parseServerMessage, SOCKET_PATH } from '@svoyak/protocol';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { pack } from './rooms/game/fixture.ts';
import { startGameRecord } from './rooms/game/record.ts';
import { roomWith } from './rooms/roomFixture.ts';
import { remember, resetRooms, roomById } from './rooms/store.ts';
import {
  createSvoyakServer,
  DOWNLOADS_GRACE_MS,
  MAX_MESSAGE_BYTES,
  type SvoyakServer,
} from './server.ts';

describe('server', () => {
  let server: SvoyakServer;
  let base: string;

  beforeEach(async () => {
    server = createSvoyakServer();
    await new Promise<void>((resolve) => server.http.listen(0, '127.0.0.1', resolve));
    const { port } = server.http.address() as AddressInfo;
    base = `127.0.0.1:${port}`;
  });

  afterEach(() => {
    process.env.SVOYAK_CONNECTIONS_PER_ADDRESS = '0';
    process.env.SVOYAK_MESSAGES_PER_SECOND = '0';
    return server.close();
  });

  function opened(): Promise<WebSocket> {
    const socket = new WebSocket(`ws://${base}${SOCKET_PATH}`);
    return new Promise((resolve, reject) => {
      socket.once('open', () => resolve(socket));
      socket.once('error', reject);
    });
  }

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

  it('answers a clock-sync ping with its own current time and the ping echoed back', async () => {
    const socket = new WebSocket(`ws://${base}${SOCKET_PATH}`);
    // Collected from the moment the socket exists, never through a sequence of `once`
    // calls — a message arriving between two separately-awaited `once`s would otherwise
    // be missed entirely.
    const messages: string[] = [];
    socket.on('message', (data) => messages.push(String(data)));
    await new Promise<void>((resolve) => socket.once('open', resolve));

    // The welcome every socket opens with is already the first message — wait past it
    // before sending the ping, so the reply waited for next is genuinely the pong.
    while (messages.length < 1) await new Promise((resolve) => setTimeout(resolve, 5));
    const sentAt = Date.now();
    socket.send(JSON.stringify({ t: 'ping', at: sentAt }));
    while (messages.length < 2) await new Promise((resolve) => setTimeout(resolve, 5));
    socket.close();

    const message = parseServerMessage(messages[1] ?? '');
    expect(message?.t).toBe('pong');
    expect(message).toMatchObject({ echo: sentAt });
    expect((message as { at: number }).at).toEqual(expect.any(Number));
  });

  it('compresses what it sends, when the browser offers to', async () => {
    const socket = new WebSocket(`ws://${base}${SOCKET_PATH}`);
    await new Promise((resolve) => socket.once('open', resolve));

    const extensions = socket.extensions;

    socket.close();
    expect(extensions).toContain('permessage-deflate');
  });

  it('turns an address away past its share of connections, and lets it in once one closes', async () => {
    process.env.SVOYAK_CONNECTIONS_PER_ADDRESS = '1';
    const first = await opened();

    const second = await opened().then(
      () => 'open',
      () => 'refused',
    );
    first.close();
    await new Promise((resolve) => first.once('close', resolve));
    const third = await opened();
    const thirdOpen = third.readyState === WebSocket.OPEN;
    third.close();

    expect(second).toBe('refused');
    expect(thirdOpen).toBe(true);
  });

  it('drops what a connection sends past its allowance a second', async () => {
    process.env.SVOYAK_MESSAGES_PER_SECOND = '1';
    const socket = await opened();
    const replies: string[] = [];
    socket.on('message', (data) => replies.push(String(data)));

    for (let ping = 0; ping < 3; ping++) socket.send(JSON.stringify({ t: 'ping', at: ping }));
    await new Promise((resolve) => setTimeout(resolve, 100));
    socket.close();

    expect(replies.filter((raw) => parseServerMessage(raw)?.t === 'pong')).toHaveLength(1);
  });

  it('closes a socket that sends a message too big to read, as a refusal rather than a fault', async () => {
    const socket = await opened();
    const closed = new Promise<number>((resolve) => socket.once('close', resolve));

    socket.send('x'.repeat(MAX_MESSAGE_BYTES + 1));

    expect(await closed).toBe(1009);
  });

  it('refuses sockets on other paths', async () => {
    const socket = new WebSocket(`ws://${base}/elsewhere`);
    await new Promise<void>((resolve) => socket.once('error', () => resolve()));
    expect(socket.readyState).not.toBe(WebSocket.OPEN);
  });
});

describe('an address that is no address', () => {
  it('is answered as a bad request, never left waiting', async () => {
    const server = createSvoyakServer();
    await new Promise<void>((resolve) => server.http.listen(0, '127.0.0.1', resolve));
    const { port } = server.http.address() as AddressInfo;

    const status = await new Promise<number | undefined>((resolve, reject) => {
      get({ host: '127.0.0.1', port, path: '//' }, (response) => {
        response.resume();
        resolve(response.statusCode);
      }).once('error', reject);
    });
    await server.close();

    expect(status).toBe(400);
  });
});

describe('shutting down', () => {
  it('waits for a slow download only so long', async () => {
    const page = mkdtempSync(join(tmpdir(), 'svoyak-client-'));
    // More than the connection itself holds, so the download stops half-way.
    writeFileSync(join(page, 'big.png'), Buffer.alloc(32 * 1024 * 1024));
    process.env.SVOYAK_CLIENT_DIR = page;
    const server = createSvoyakServer();
    await new Promise<void>((resolve) => server.http.listen(0, '127.0.0.1', resolve));
    const { port } = server.http.address() as AddressInfo;
    const download = await new Promise<IncomingMessage>((resolve) =>
      get({ host: '127.0.0.1', port, path: '/big.png' }, resolve),
    );
    download.once('error', () => undefined);
    const startedAt = Date.now();

    await server.close();

    expect(Date.now() - startedAt).toBeLessThan(DOWNLOADS_GRACE_MS + 1_000);
    download.destroy();
    delete process.env.SVOYAK_CLIENT_DIR;
    rmSync(page, { recursive: true, force: true });
  });

  it('saves every running game paused, for the host to resume after the restart', async () => {
    const room = roomWith([], { game: startGameRecord(pack, [1]), startedAt: 1 });
    remember(room);
    const server = createSvoyakServer();
    await new Promise<void>((resolve) => server.http.listen(0, '127.0.0.1', resolve));

    await server.close();
    resetRooms();

    expect(roomById(room.roomId)?.game?.pausedSince).toEqual(expect.any(Number));
  });
});
