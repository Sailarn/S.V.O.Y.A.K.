import {
  DEFAULT_SOUND_MAP,
  NETWORK_PATH,
  type NetworkInfo,
  PACKS_PATH,
  ROOMS_PATH,
  type RoomList,
} from '@svoyak/protocol';
import { afterEach, describe, expect, it } from 'vitest';
import { base, createRoom, packId, useLiveServer } from './rooms/live/harness.ts';

useLiveServer();

afterEach(() => {
  // Back to how every test runs: no limits.
  for (const name of ['SVOYAK_MAX_ROOMS', 'SVOYAK_ROOMS_PER_HOUR', 'SVOYAK_UPLOADS_PER_HOUR']) {
    process.env[name] = '0';
  }
});

function postRoom(pack: string): Promise<Response> {
  return fetch(`${base}${ROOMS_PATH}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'X',
      packId: pack,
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
}

function postPack(): Promise<Response> {
  return fetch(`${base}${PACKS_PATH}`, { method: 'POST', body: 'not a pack' });
}

describe('creating a room', () => {
  it('answers with a pin and a host key', async () => {
    const room = await createRoom();

    expect(room.pin).toMatch(/^\d{6}$/);
    expect(room.roomId).not.toBe('');
    expect(room.hostKey).not.toBe('');
  });

  it('refuses a pack the server does not have', async () => {
    const response = await postRoom('0'.repeat(64));

    expect(response.status).toBe(404);
  });

  it('refuses a room once the server holds as many as it may', async () => {
    await createRoom();
    process.env.SVOYAK_MAX_ROOMS = '1';

    const response = await postRoom(packId);

    expect(response.status).toBe(503);
  });

  it('refuses an address more rooms than its hourly allowance', async () => {
    process.env.SVOYAK_ROOMS_PER_HOUR = '1';

    const statuses = [(await postRoom(packId)).status, (await postRoom(packId)).status];

    expect(statuses.at(-1)).toBe(429);
  });
});

describe('uploading a pack', () => {
  it('refuses an address more uploads than its hourly allowance', async () => {
    process.env.SVOYAK_UPLOADS_PER_HOUR = '1';

    const statuses = [(await postPack()).status, (await postPack()).status];

    expect(statuses.at(-1)).toBe(429);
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

describe('the stats page', () => {
  it('is not there without the key', async () => {
    process.env.SVOYAK_STATS_KEY = 'owner-only';

    const response = await fetch(`${base}/stats?key=guess`);

    expect(response.status).toBe(404);
  });

  it('shows the server’s numbers with the key, never cached', async () => {
    process.env.SVOYAK_STATS_KEY = 'owner-only';

    const response = await fetch(`${base}/api/stats?key=owner-only`);
    const body = (await response.json()) as { rooms: { total: number } };

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(body.rooms.total).toEqual(expect.any(Number));
  });
});
