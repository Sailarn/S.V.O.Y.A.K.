import { MAX_SOUND_BYTES, SOUNDS_PATH, type SoundUploadResult } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { base, useLiveServer } from '../rooms/live/harness.ts';

useLiveServer();

const MP3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(64, 7)]);

const upload = (body: Buffer) =>
  fetch(`${base}${SOUNDS_PATH}`, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream' },
    body: new Uint8Array(body),
  });

describe('a host’s own sound', () => {
  it('is stored once by its content and served back as audio only', async () => {
    const first = (await (await upload(MP3)).json()) as SoundUploadResult;
    const again = (await (await upload(MP3)).json()) as SoundUploadResult;

    const served = await fetch(`${base}${SOUNDS_PATH}/${first.id.slice('mine:'.length)}`);

    expect(first.id).toMatch(/^mine:[0-9a-f]{64}$/);
    expect(again.id).toBe(first.id);
    expect(served.headers.get('content-type')).toBe('audio/mpeg');
    expect(served.headers.get('x-content-type-options')).toBe('nosniff');
    expect(Buffer.from(await served.arrayBuffer())).toEqual(MP3);
  });

  it('refuses a file that is not audio', async () => {
    const response = await upload(Buffer.from('<html><script>alert(1)</script>'));

    expect(response.status).toBe(415);
  });

  it('refuses a file past the size limit', async () => {
    const response = await upload(Buffer.concat([MP3, Buffer.alloc(MAX_SOUND_BYTES)]));

    expect(response.status).toBe(413);
  });

  it('says whether the server has it, without sending it', async () => {
    const { id } = (await (await upload(MP3)).json()) as SoundUploadResult;

    const present = await fetch(`${base}${SOUNDS_PATH}/${id.slice('mine:'.length)}`, {
      method: 'HEAD',
    });
    const missing = await fetch(`${base}${SOUNDS_PATH}/${'a'.repeat(64)}`, { method: 'HEAD' });

    expect(present.status).toBe(200);
    expect(missing.status).toBe(404);
  });
});
