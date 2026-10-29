import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  MEDIA_ABILITIES_PATH,
  MEDIA_CONVERT_PATH,
  MEDIA_FETCH_PATH,
  type MediaAbilities,
} from '@svoyak/protocol';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PRIVATE_LINKS_ENV } from '../packs/fetchExternal.ts';
import { base, useLiveServer } from '../rooms/live/harness.ts';
import { hasFfmpeg } from './ffmpeg.ts';

useLiveServer();

const PICTURE = Buffer.from('89504e470d0a1a0a00', 'hex');
let internet: Server;
let origin: string;
/** Answers the stand-in internet has begun and holds open, until a test lets them end. */
const held: ServerResponse[] = [];

beforeAll(async () => {
  // The stand-in internet is on this machine, which links may reach only when the server says.
  process.env[PRIVATE_LINKS_ENV] = 'allow';
  internet = createServer((req, res) => {
    if (req.url === '/boat.png') res.writeHead(200, { 'content-type': 'image/png' }).end(PICTURE);
    else if (req.url === '/page.html')
      res.writeHead(200, { 'content-type': 'text/html' }).end('<p>');
    else if (req.url === '/tune.mp3') {
      res.writeHead(200, { 'content-type': 'application/octet-stream' }).end(PICTURE);
    } else if (req.url === '/film.mp4') {
      res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': `${60 * 1024 * 1024}` });
      res.flushHeaders();
      held.push(res);
    } else if (req.url === '/slow.png') {
      res.writeHead(200, { 'content-type': 'image/png' }).write(PICTURE);
      held.push(res);
    } else res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => internet.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(internet.address() as AddressInfo).port}`;
});

afterAll(() => {
  delete process.env[PRIVATE_LINKS_ENV];
  internet.closeAllConnections();
  internet.close();
});

function fetchLink(url: string) {
  return fetch(`${base}${MEDIA_FETCH_PATH}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url }),
  });
}

describe('the media helper', () => {
  it('says whether it can convert', async () => {
    const abilities = (await (
      await fetch(`${base}${MEDIA_ABILITIES_PATH}`)
    ).json()) as MediaAbilities;

    expect(abilities.ffmpeg).toBe(await hasFfmpeg());
  });

  it('downloads a link and hands the bytes over', async () => {
    const response = await fetchLink(`${origin}/boat.png`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('content-security-policy')).toMatch(/^sandbox;/);
    expect(Buffer.from(await response.arrayBuffer())).toEqual(PICTURE);
  });

  it('says why a link didn’t come', async () => {
    const response = await fetchLink(`${origin}/gone.png`);

    expect(response.status).toBe(502);
  });

  it('passes on only a picture, a sound or a video, never a page', async () => {
    const statuses = await Promise.all(
      ['/page.html', '/tune.mp3'].map(async (path) => (await fetchLink(`${origin}${path}`)).status),
    );

    expect(statuses).toEqual([415, 200]);
  });

  it('refuses a file its server says is over the size limit, before any of it comes', async () => {
    const response = await fetchLink(`${origin}/film.mp4`);

    expect(response.status).toBe(413);
  });

  it('downloads two at a time for an address, and asks the third to come back in a moment', async () => {
    const first = await fetchLink(`${origin}/slow.png`);
    const second = await fetchLink(`${origin}/slow.png`);

    const third = await fetchLink(`${origin}/slow.png`);
    for (const response of held.splice(0)) response.end();
    await Promise.all([first.arrayBuffer(), second.arrayBuffer()]);

    expect([first.status, second.status, third.status]).toEqual([200, 200, 503]);
    expect(third.headers.get('retry-after')).toBe('3');
  });

  it('refuses an address that isn’t http or https', async () => {
    const response = await fetchLink('file:///etc/passwd');

    expect(response.status).toBe(400);
  });

  it('refuses a target it doesn’t make', async () => {
    const response = await fetch(`${base}${MEDIA_CONVERT_PATH}?to=exe`, {
      method: 'POST',
      body: 'x',
    });

    expect(response.status).toBe(400);
  });
});

describe.skipIf(!(await hasFfmpeg()))('converting through the helper (needs ffmpeg)', () => {
  it('converts sound to MP3', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'svoyak-route-')), 'tone.wav');
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=duration=1', path]);

    const response = await fetch(`${base}${MEDIA_CONVERT_PATH}?to=mp3`, {
      method: 'POST',
      body: readFileSync(path),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('audio/mpeg');
  });

  it('answers 415 for what ffmpeg can’t read', async () => {
    const response = await fetch(`${base}${MEDIA_CONVERT_PATH}?to=mp4`, {
      method: 'POST',
      body: 'nope',
    });

    expect(response.status).toBe(415);
  });
});
