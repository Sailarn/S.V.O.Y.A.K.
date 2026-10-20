import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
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

beforeAll(async () => {
  // The stand-in internet is on this machine, which links may reach only when the server says.
  process.env[PRIVATE_LINKS_ENV] = 'allow';
  internet = createServer((req, res) => {
    if (req.url === '/boat.png') res.writeHead(200, { 'content-type': 'image/png' }).end(PICTURE);
    else res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => internet.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(internet.address() as AddressInfo).port}`;
});

afterAll(() => {
  delete process.env[PRIVATE_LINKS_ENV];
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
