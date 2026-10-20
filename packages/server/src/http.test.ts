import {
  DEFAULT_SOUND_MAP,
  NETWORK_PATH,
  type NetworkInfo,
  ROOMS_PATH,
  type RoomList,
} from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { base, createRoom, useLiveServer } from './rooms/live/harness.ts';

useLiveServer();

describe('creating a room', () => {
  it('answers with a pin and a host key', async () => {
    const room = await createRoom();

    expect(room.pin).toMatch(/^\d{6}$/);
    expect(room.roomId).not.toBe('');
    expect(room.hostKey).not.toBe('');
  });

  it('refuses settings far bigger than any room needs, without holding them', async () => {
    const response = await fetch(`${base}${ROOMS_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'x'.repeat(100 * 1024) }),
    });

    expect(response.status).toBe(400);
  });

  it('refuses a pack the server does not have', async () => {
    const response = await fetch(`${base}${ROOMS_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'X',
        packId: '0'.repeat(64),
        players: 2,
        rules: {
          thinkSeconds: 25,
          answerSeconds: 25,
          falseStart: true,
          falseStartSeconds: 3,
          penalty: true,
          automatic: false,
          watchersOnlySound: false,
          finalForEveryone: false,
          autoPause: true,
          soundMap: DEFAULT_SOUND_MAP,
        },
      }),
    });

    expect(response.status).toBe(404);
  });
});

describe('the game list', () => {
  it('finds a room by part of its name and never leaks the password', async () => {
    await createRoom({ name: 'Вечір п’ятниці', password: 'secret' });

    const response = await fetch(`${base}${ROOMS_PATH}?q=п’ятниц`);
    const body = (await response.json()) as RoomList;

    expect(body.rooms.map((room) => room.name)).toContain('Вечір п’ятниці');
    expect(body.rooms.find((room) => room.name === 'Вечір п’ятниці')?.locked).toBe(true);
    expect(JSON.stringify(body)).not.toContain('secret');
  });

  it('finds a room by its pin', async () => {
    const room = await createRoom({ name: 'За кодом' });

    const response = await fetch(`${base}/api/rooms/by-pin/${room.pin}`);

    expect(await response.json()).toMatchObject({ roomId: room.roomId, name: 'За кодом' });
  });
});

describe('the network the server is on', () => {
  it('says where other devices can reach it', async () => {
    const response = await fetch(`${base}${NETWORK_PATH}`);
    const body = (await response.json()) as NetworkInfo;

    expect(response.status).toBe(200);
    expect(Array.isArray(body.lanAddresses)).toBe(true);
    expect(body.publicUrl ?? null).toBe(process.env.SVOYAK_PUBLIC_URL ?? null);
  });
});
