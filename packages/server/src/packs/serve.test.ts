import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { get, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { PACK_KEY_HEADER } from '@svoyak/protocol';
import { MAX_MEDIA_FILE_BYTES } from '@svoyak/siq';
import { SAMPLE_PACK_XML } from '@svoyak/siq/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Zip } from 'yauzl-promise';
import { createSvoyakServer, type SvoyakServer } from '../server.ts';
import { importPack } from './import.ts';
import { packKeyOf } from './packKey.ts';
import { contentTypeFor, forgetPack, readPack, readPackFile } from './serve.ts';

const workspace = mkdtempSync(join(tmpdir(), 'svoyak-serve-'));
const PICTURE = 'a pretend jpeg';

let server: SvoyakServer;
let base: string;
let packId: string;

function buildArchive(): Buffer {
  const build = mkdtempSync(join(tmpdir(), 'svoyak-build-'));
  writeFileSync(join(build, 'content.xml'), SAMPLE_PACK_XML);
  execFileSync('mkdir', ['-p', join(build, 'Images')]);
  writeFileSync(join(build, 'Images', 'i (1).jpg'), PICTURE);
  execFileSync('mkdir', ['-p', join(build, 'Video')]);
  // Over the hard cap once unpacked, a few kilobytes zipped.
  writeFileSync(join(build, 'Video', 'film.mp4'), Buffer.alloc(MAX_MEDIA_FILE_BYTES + 1));
  // More than a connection itself holds: a download that stops being read stops half-way.
  writeFileSync(join(build, 'Video', 'clip.mp4'), Buffer.alloc(32 * 1024 * 1024));
  execFileSync('zip', ['-q', '-r', join(build, 'pack.siq'), 'content.xml', 'Images', 'Video'], {
    cwd: build,
  });
  return readFileSync(join(build, 'pack.siq'));
}

beforeAll(async () => {
  process.env.SVOYAK_DATA_DIR = workspace;
  ({ packId } = await importPack('sample.siq', Readable.from(buildArchive())));

  server = createSvoyakServer();
  await new Promise<void>((resolve) => server.http.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await server.close();
  rmSync(workspace, { recursive: true, force: true });
});

describe('contentTypeFor', () => {
  it('names the type a browser needs to play the file', () => {
    expect(contentTypeFor('Video/x.mp4')).toBe('video/mp4');
    expect(contentTypeFor('Audio/x.MP3')).toBe('audio/mpeg');
    expect(contentTypeFor('Images/x.unknown')).toBe('application/octet-stream');
  });
});

/** The pack's questions, opened as the browser that uploaded it opens them. */
function openPack(id: string): Promise<Response> {
  return fetch(`${base}/api/packs/${id}`, { headers: { [PACK_KEY_HEADER]: packKeyOf(id) } });
}

describe('GET /api/packs/:id', () => {
  it('returns the whole parsed pack to the browser that uploaded it', async () => {
    const response = await openPack(packId);
    const pack = await response.json();

    expect(response.status).toBe(200);
    expect(pack.name).toBe('Sample pack');
    expect(pack.rounds).toHaveLength(2);
  });

  it('refuses the questions and answers to anyone without its key', async () => {
    const response = await fetch(`${base}/api/packs/${packId}`);

    expect(response.status).toBe(403);
  });

  it('says plainly when a pack is gone', async () => {
    const response = await openPack('0'.repeat(64));

    expect(response.status).toBe(404);
  });
});

describe('readPack', () => {
  it('reads a pack off disk once, however often the game asks', async () => {
    const first = await readPack(packId);

    const second = await readPack(packId);

    expect(second).toBe(first);
  });

  it('reads a pack afresh once it was deleted', async () => {
    const first = await readPack(packId);

    forgetPack(packId);
    const again = await readPack(packId);

    expect(again).not.toBe(first);
    expect(again).toEqual(first);
  });
});

describe('readPackFile', () => {
  it('reads a small file of the pack whole', async () => {
    const bytes = await readPackFile(packId, 'Images/i (1).jpg', 1024);

    expect(bytes?.toString('utf8')).toBe(PICTURE);
  });

  it('reads nothing of a file that unpacks past the cap it is given', async () => {
    const bytes = await readPackFile(packId, 'Video/film.mp4', 1024);

    expect(bytes).toBeNull();
  });
});

describe('GET /api/packs/:id/media/:entry', () => {
  it('serves a file out of the archive, matching the name in the question', async () => {
    const response = await fetch(`${base}/api/packs/${packId}/media/Images/i%20(1).jpg`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/jpeg');
    expect(await response.text()).toBe(PICTURE);
  });

  it('leaves out a file over the hard cap, as if the pack had none', async () => {
    const response = await fetch(`${base}/api/packs/${packId}/media/Video/film.mp4`);

    expect(response.status).toBe(404);
  });

  it('serves many screens at once from the one open archive', async () => {
    const url = `${base}/api/packs/${packId}/media/Images/i%20(1).jpg`;

    const bodies = await Promise.all(
      Array.from({ length: 12 }, async () => (await fetch(url)).text()),
    );

    expect(bodies.every((body) => body === PICTURE)).toBe(true);
  });

  it('still serves a pack it let go of, opening it again', async () => {
    forgetPack(packId);

    const response = await fetch(`${base}/api/packs/${packId}/media/Images/i%20(1).jpg`);

    expect(await response.text()).toBe(PICTURE);
  });

  it("serves every file as a stranger's: sandboxed, never sniffed into a page of the game's", async () => {
    const response = await fetch(`${base}/api/packs/${packId}/media/Images/i%20(1).jpg`);

    expect(response.headers.get('content-security-policy')).toMatch(/^sandbox;/);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('serves a byte range, so video can seek', async () => {
    const response = await fetch(`${base}/api/packs/${packId}/media/Images/i%20(1).jpg`, {
      headers: { range: 'bytes=2-5' },
    });

    expect(response.status).toBe(206);
    expect(response.headers.get('content-range')).toBe(`bytes 2-5/${PICTURE.length}`);
    expect(await response.text()).toBe(PICTURE.slice(2, 6));
  });

  it('404s for a file the pack does not carry', async () => {
    const response = await fetch(`${base}/api/packs/${packId}/media/Images/nope.jpg`);

    expect(response.status).toBe(404);
  });

  it('lets the pack go once everyone reading from it is gone, a download cut off included', async () => {
    const closed = vi.spyOn(Zip.prototype, 'close');
    const address = new URL(`${base}/api/packs/${packId}/media/Video/clip.mp4`);
    const download = await new Promise<IncomingMessage>((resolve) => get(address, resolve));
    // Stopped half-way, the server waits for room to send more; then the phone is gone.
    await new Promise((resolve) => download.once('data', resolve));
    download.pause();
    await new Promise((resolve) => setTimeout(resolve, 200));

    forgetPack(packId);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const whileReading = closed.mock.calls.length;
    download.destroy();

    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(whileReading).toBe(0);
    closed.mockRestore();
  });

  it('survives a client that walks away mid-download', async () => {
    const abort = new AbortController();
    const request = fetch(`${base}/api/packs/${packId}/media/Images/i%20(1).jpg`, {
      signal: abort.signal,
    });
    abort.abort();
    await request.catch(() => undefined);

    const after = await openPack(packId);

    expect(after.status).toBe(200);
  });
});
