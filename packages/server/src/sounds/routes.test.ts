import {
  DEFAULT_SOUND_MAP,
  HOST_KEY_HEADER,
  MAX_SOUND_BYTES,
  ROOMS_PATH,
  roomSoundMapPath,
  roomSoundsPath,
  type SoundUploadResult,
} from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { base, connect, createRoom, useLiveServer } from '../rooms/live/harness.ts';
import { storedSound, sweepSounds } from './store.ts';

useLiveServer();

const MP3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(64, 7)]);

type Room = Awaited<ReturnType<typeof createRoom>>;

const upload = (room: Room, body: Buffer, hostKey: string | null = room.hostKey) =>
  fetch(`${base}${roomSoundsPath(room.roomId)}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/octet-stream',
      ...(hostKey === null ? {} : { [HOST_KEY_HEADER]: hostKey }),
    },
    body: new Uint8Array(body),
  });

describe('a room’s own sounds', () => {
  it('are stored once by their content and served back as audio only', async () => {
    const room = await createRoom();

    const first = (await (await upload(room, MP3)).json()) as SoundUploadResult;
    const again = (await (await upload(room, MP3)).json()) as SoundUploadResult;
    const served = await fetch(`${base}${roomSoundsPath(room.roomId)}/${first.id}`);

    expect(first.id).toMatch(/^[0-9a-f]{64}$/);
    expect(again.id).toBe(first.id);
    expect(served.headers.get('content-type')).toBe('audio/mpeg');
    expect(served.headers.get('x-content-type-options')).toBe('nosniff');
    expect(Buffer.from(await served.arrayBuffer())).toEqual(MP3);
  });

  it('are taken from the browser that opened the room only', async () => {
    const room = await createRoom();

    const without = await upload(room, MP3, null);
    const wrong = await upload(room, MP3, 'not-the-key');

    expect(without.status).toBe(403);
    expect(wrong.status).toBe(403);
  });

  it('refuse a file that is not audio, or past the size limit', async () => {
    const room = await createRoom();

    const notAudio = await upload(room, Buffer.from('<html><script>alert(1)</script>'));
    const tooLarge = await upload(room, Buffer.concat([MP3, Buffer.alloc(MAX_SOUND_BYTES)]));

    expect(notAudio.status).toBe(415);
    expect(tooLarge.status).toBe(413);
  });

  it('say whether they are there, without sending them', async () => {
    const room = await createRoom();
    const { id } = (await (await upload(room, MP3)).json()) as SoundUploadResult;

    const present = await fetch(`${base}${roomSoundsPath(room.roomId)}/${id}`, { method: 'HEAD' });
    const missing = await fetch(`${base}${roomSoundsPath(room.roomId)}/${'a'.repeat(64)}`, {
      method: 'HEAD',
    });

    expect(present.status).toBe(200);
    expect(missing.status).toBe(404);
  });

  it('go with the room when it is removed', async () => {
    const room = await createRoom();
    const { id } = (await (await upload(room, MP3)).json()) as SoundUploadResult;

    await fetch(`${base}${ROOMS_PATH}/${room.roomId}`, {
      method: 'DELETE',
      headers: { [HOST_KEY_HEADER]: room.hostKey },
    });

    expect(storedSound(room.roomId, id)).toBeNull();
  });

  it('are swept away once no room holds them', async () => {
    const room = await createRoom();
    const { id } = (await (await upload(room, MP3)).json()) as SoundUploadResult;

    sweepSounds(new Set());

    expect(storedSound(room.roomId, id)).toBeNull();
  });
});

describe('what a room plays', () => {
  const put = (room: Room, body: unknown, hostKey = room.hostKey) =>
    fetch(`${base}${roomSoundMapPath(room.roomId)}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', [HOST_KEY_HEADER]: hostKey },
      body: JSON.stringify(body),
    });

  it('is set by the host, and every device is told', async () => {
    const room = await createRoom();
    const watcher = await connect();
    watcher.join(room.roomId, 'watcher');
    await watcher.next('joined');
    const { id } = (await (await upload(room, MP3)).json()) as SoundUploadResult;

    const response = await put(room, { ...DEFAULT_SOUND_MAP, right: id });
    const view = await watcher.next('room', (message) => message.room.rules.soundMap.right === id);

    expect(response.status).toBe(204);
    expect(view.room.rules.soundMap.wrong).toBeNull();
    watcher.close();
  });

  it('refuses anyone but the host, and a map it does not understand', async () => {
    const room = await createRoom();

    const stranger = await put(room, DEFAULT_SOUND_MAP, 'not-the-key');
    const nonsense = await put(room, { right: '../etc/passwd' });

    expect(stranger.status).toBe(403);
    expect(nonsense.status).toBe(400);
  });
});
