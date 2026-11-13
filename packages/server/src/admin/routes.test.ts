import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { base, connect, createRoom, useLiveServer } from '../rooms/live/harness.ts';
import { roomById } from '../rooms/store.ts';
import { hashPassword } from './password.ts';
import { closeSessions, openSession } from './sessions.ts';

useLiveServer();

let cookie = '';

beforeEach(() => {
  process.env.SVOYAK_ADMIN_USER = 'owner';
  process.env.SVOYAK_ADMIN_PASSWORD_HASH = hashPassword('correct horse');
  cookie = `svoyak_admin=${openSession()}`;
});

afterEach(() => closeSessions());

function admin(path: string, init: RequestInit = {}, withSession = true): Promise<Response> {
  return fetch(`${base}/api/admin/${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(withSession ? { cookie } : {}),
      ...init.headers,
    },
  });
}

describe('the admin API, signed out', () => {
  it('shows nothing and closes nothing', async () => {
    const reads = await admin('overview', {}, false);
    const closes = await admin('games/close-empty', { method: 'POST', body: '{}' }, false);

    expect([reads.status, closes.status]).toEqual([401, 401]);
  });

  it('turns a wrong password away without saying which part was wrong', async () => {
    const response = await admin(
      'login',
      { method: 'POST', body: JSON.stringify({ user: 'owner', password: 'guess' }) },
      false,
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'wrong' });
  });

  it('takes no session cookie it did not give out', async () => {
    const response = await fetch(`${base}/api/admin/overview`, {
      headers: { cookie: 'svoyak_admin=forged' },
    });

    expect(response.status).toBe(401);
  });
});

describe('signing in over HTTP', () => {
  it('sets an httpOnly, same-site session cookie for the right password', async () => {
    const response = await admin(
      'login',
      { method: 'POST', body: JSON.stringify({ user: 'owner', password: 'correct horse' }) },
      false,
    );

    expect(response.status).toBe(204);
    expect(response.headers.get('set-cookie')).toMatch(/HttpOnly; SameSite=Strict/);
  });
});

describe('the admin API, signed in', () => {
  it('shows the server and its games', async () => {
    const room = await createRoom();

    const overview = await (await admin('overview')).json();
    const games = await (await admin('games')).json();

    expect(overview.rooms.total).toBeGreaterThan(0);
    expect(games.live.map((game: { roomId: string }) => game.roomId)).toContain(room.roomId);
  });

  it('sums up a span of the history, and reads an unknown range as a day', async () => {
    const week = await admin('summary?range=week');
    const unknown = await admin('summary?range=decade');

    expect(week.status).toBe(200);
    expect(await week.json()).toMatchObject({ started: expect.any(Number), packs: [] });
    expect(unknown.status).toBe(200);
  });

  it('says who is on, by role and by device', async () => {
    const overview = await (await admin('overview')).json();

    expect(overview.people).toEqual({ hosts: 0, players: 0, watchers: 0, elsewhere: 0 });
    expect(overview.devices).toEqual({ systems: [], browsers: [] });
  });

  it('stops the server and opens it again, and sets the traffic brake', async () => {
    const stopped = await admin('control', {
      method: 'POST',
      body: JSON.stringify({ mode: 'noNewGames' }),
    });
    const braked = await admin('control/brake', {
      method: 'POST',
      body: JSON.stringify({ gb: 50 }),
    });
    const overview = await (await admin('overview')).json();
    const opened = await admin('control', {
      method: 'POST',
      body: JSON.stringify({ mode: 'open' }),
    });
    const nonsense = await admin('control', {
      method: 'POST',
      body: JSON.stringify({ mode: 'x' }),
    });

    expect(await stopped.json()).toMatchObject({ mode: 'noNewGames', by: 'owner' });
    expect(braked.status).toBe(200);
    expect(overview.budget).toMatchObject({ freeTrafficGb: 10_240, brakeGb: 50 });
    expect(overview.limits.map((limit: { name: string }) => limit.name)).toContain(
      'SVOYAK_MAX_ROOMS',
    );
    expect(await opened.json()).toMatchObject({ mode: 'open', by: null });
    expect(nonsense.status).toBe(400);
  });

  it('sums up the months and hands the history out as CSV', async () => {
    const months = await (await admin('months')).json();
    const games = await admin('export/games.csv');

    expect(months[0]).toMatchObject({ month: expect.stringMatching(/^\d{4}-\d{2}$/) });
    expect(games.headers.get('content-type')).toContain('text/csv');
    expect(games.headers.get('content-disposition')).toContain('svoyak-games.csv');
  });

  it('closes a game, and its screens are told', async () => {
    const room = await createRoom();
    const host = await connect();
    host.join(room.roomId, 'host');
    await host.next('joined');

    const response = await admin(`games/${room.roomId}/close`, { method: 'POST', body: '{}' });

    expect(response.status).toBe(200);
    expect(roomById(room.roomId)).toBeUndefined();
    await host.next('room_removed');
  });

  it('closes every game nobody is in', async () => {
    const empty = await createRoom();

    const response = await admin('games/close-empty', { method: 'POST', body: '{}' });

    expect((await response.json()).closed).toBeGreaterThan(0);
    expect(roomById(empty.roomId)).toBeUndefined();
  });

  it('refuses a change sent as a form, which another site could send', async () => {
    const room = await createRoom();

    const response = await admin(`games/${room.roomId}/close`, {
      method: 'POST',
      body: 'x=1',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
    });

    expect(response.status).toBe(400);
    expect(roomById(room.roomId)).toBeDefined();
  });

  it('signs out, and the session is gone', async () => {
    await admin('logout', { method: 'POST', body: '{}' });

    expect((await admin('me')).status).toBe(401);
  });
});
