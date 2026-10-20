import type { AddressInfo } from 'node:net';
import { HEALTH_PATH, HealthResponse, parseServerMessage, SOCKET_PATH } from '@svoyak/protocol';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { pack } from './rooms/game/fixture.ts';
import { startGameRecord } from './rooms/game/record.ts';
import { roomWith } from './rooms/roomFixture.ts';
import { remember, resetRooms, roomById } from './rooms/store.ts';
import { createSvoyakServer, MAX_MESSAGE_BYTES, type SvoyakServer } from './server.ts';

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

  it('closes a socket that sends a message heavier than any the game sends', async () => {
    const socket = new WebSocket(`ws://${base}${SOCKET_PATH}`);
    await new Promise((resolve) => socket.once('open', resolve));

    socket.send('x'.repeat(MAX_MESSAGE_BYTES + 1));
    const code = await new Promise<number>((resolve) => socket.once('close', resolve));

    expect(code).toBe(1009);
  });

  it('refuses sockets on other paths', async () => {
    const socket = new WebSocket(`ws://${base}/elsewhere`);
    await new Promise<void>((resolve) => socket.once('error', () => resolve()));
    expect(socket.readyState).not.toBe(WebSocket.OPEN);
  });
});

describe('shutting down', () => {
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
