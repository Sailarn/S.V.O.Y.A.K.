import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { watchHttp } from './http.ts';

const SOUND = Buffer.alloc(5_000, 1);

let server: Server | null = null;

afterEach(() => {
  server?.close();
  server = null;
});

/** A server whose one sound is sent the way the real one sends files: headers through
 *  `writeHead`, the body in chunks. Hands back where it listens and what the log was given. */
async function soundServer(): Promise<{ base: string; noted: Record<string, unknown>[] }> {
  const noted: Record<string, unknown>[] = [];
  const logs = { note: (_roomId: string, entry: Record<string, unknown>) => noted.push(entry) };
  server = createServer(
    watchHttp((_req, res) => {
      res.writeHead(200, { 'content-length': SOUND.length });
      res.write(SOUND.subarray(0, 2_000));
      res.end(SOUND.subarray(2_000));
    }, logs),
  );
  await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
  return { base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, noted };
}

describe('watchHttp', () => {
  it('notes the bytes of a file sent with its headers through writeHead', async () => {
    const { base, noted } = await soundServer();

    await (await fetch(`${base}/api/rooms/room-1/sounds/tone.mp3`)).arrayBuffer();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(noted).toEqual([expect.objectContaining({ kind: 'sound', bytes: SOUND.length })]);
  });

  it('names the browser that asked, from its cookie', async () => {
    const { base, noted } = await soundServer();

    await (
      await fetch(`${base}/api/rooms/room-1/sounds/tone.mp3`, {
        headers: { cookie: 'other=1; svoyak-browser=ab12cd34' },
      })
    ).arrayBuffer();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(noted).toEqual([expect.objectContaining({ browser: 'ab12cd34' })]);
  });
});
