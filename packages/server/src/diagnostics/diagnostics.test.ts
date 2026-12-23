import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  base,
  connect,
  openQuestion,
  packId,
  playingRoom,
  racedWonByOther,
  useLiveServer,
} from '../rooms/live/harness.ts';
import { roomById } from '../rooms/store.ts';
import { startDiagnostics } from './index.ts';
import { roomLogDir } from './writer.ts';

process.env.SVOYAK_DIAGNOSTICS = '1';
useLiveServer();
afterAll(() => {
  delete process.env.SVOYAK_DIAGNOSTICS;
});

/** The room's log once what is held has been written out. */
async function logOf(roomId: string): Promise<Record<string, unknown>[]> {
  await new Promise((resolve) => setTimeout(resolve, 1_300));
  return readFileSync(join(roomLogDir(), `${roomId}.jsonl`), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

describe('the diagnostics log', () => {
  it('notes who joined each room and how their connection ended', async () => {
    const { room, host, picker, other } = await playingRoom();
    picker.close();

    const lines = await logOf(room.roomId);

    const joined = lines.filter((line) => line.event === 'joined').map((line) => line.role);
    expect(joined).toEqual(expect.arrayContaining(['host', 'player']));
    expect(lines).toContainEqual(
      expect.objectContaining({ kind: 'connection', event: 'closed', role: 'player' }),
    );
    host.close();
    other.close();
  });

  it('counts the bytes of the messages themselves, either way', async () => {
    const { room, host, picker, other } = await playingRoom();
    const watcher = await connect();
    let received = 0;
    watcher.socket.on('message', (raw: Buffer) => {
      received += raw.byteLength;
    });
    const join = JSON.stringify({
      t: 'join',
      roomId: room.roomId,
      role: 'watcher',
      name: 'ТВ',
      pic: null,
    });
    watcher.socket.send(join);
    await watcher.next('joined');
    await new Promise((resolve) => setTimeout(resolve, 50));

    watcher.close();
    const lines = await logOf(room.roomId);

    // The watcher sent only its join, so what came in is exactly that. What went out is at
    // least what arrived: a broadcast sent as it closed may never have reached it.
    const closed = lines.find((line) => line.event === 'closed' && line.role === 'watcher');
    expect(closed?.bytesIn).toBe(Buffer.byteLength(join));
    expect(closed?.bytesOut).toBeGreaterThanOrEqual(received);
    expect(received).toBeGreaterThan(0);
    host.close();
    picker.close();
    other.close();
  });

  it('notes a buzz with how long after its press it arrived', async () => {
    const { room, host, picker, other } = await racedWonByOther();

    const lines = await logOf(room.roomId);

    const buzz = lines.find((line) => line.kind === 'buzz');
    expect(buzz).toEqual(expect.objectContaining({ role: 'player', lagMs: expect.any(Number) }));
    host.close();
    picker.close();
    other.close();
  });

  it('notes a pass, and an app going to the background', async () => {
    const { room, host, picker, other } = await openQuestion();

    picker.socket.send(JSON.stringify({ t: 'pass_question' }));
    other.socket.send(JSON.stringify({ t: 'presence', hidden: true }));
    const lines = await logOf(room.roomId);

    expect(lines).toContainEqual(expect.objectContaining({ kind: 'pass', seat: 1 }));
    expect(lines).toContainEqual(
      expect.objectContaining({ kind: 'presence', hidden: true, seat: 2 }),
    );
    host.close();
    picker.close();
    other.close();
  });

  it('names a player by an id that outlives a rename, with the name they go by at each line, and never their token', async () => {
    const { room, host, picker, other } = await openQuestion();
    const joined = (await logOf(room.roomId)).find(
      (line) => line.event === 'joined' && line.seat === 1,
    );

    picker.socket.send(JSON.stringify({ t: 'profile', name: 'Нове імʼя', pic: null }));
    await new Promise((resolve) => setTimeout(resolve, 100));
    picker.socket.send(JSON.stringify({ t: 'pass_question' }));
    const lines = await logOf(room.roomId);

    const pass = lines.find((line) => line.kind === 'pass');
    expect(typeof joined?.player).toBe('string');
    expect(pass).toEqual(
      expect.objectContaining({ player: joined?.player, name: 'Нове імʼя', seat: 1 }),
    );
    expect(pass?.browser).toBeDefined();
    const log = JSON.stringify(lines);
    for (const member of roomById(room.roomId)?.members ?? []) {
      expect(log).not.toContain(member.token);
    }
    host.close();
    picker.close();
    other.close();
  });

  it('notes what a screen reports about itself', async () => {
    const { room, host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'diag', kind: 'rtt', data: { ms: 42 } }));
    const lines = await logOf(room.roomId);

    expect(lines).toContainEqual(
      expect.objectContaining({ kind: 'screen', report: 'rtt', role: 'player', ms: 42 }),
    );
    host.close();
    picker.close();
    other.close();
  });

  it('notes a media file asked for, with how it went', async () => {
    const { room, host, picker, other } = await playingRoom();

    await fetch(`${base}/api/packs/${packId}/media/Images/nope.jpg`);
    const lines = await logOf(room.roomId);

    expect(lines).toContainEqual(
      expect.objectContaining({ kind: 'media', file: 'Images/nope.jpg', status: 404 }),
    );
    host.close();
    picker.close();
    other.close();
  });

  it('is off unless asked for', () => {
    expect(startDiagnostics({})).toBeNull();
  });
});
