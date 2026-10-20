import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { parsePackage, SAMPLE_PACK_XML } from '@svoyak/siq';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  downloadLink,
  fetchExternalMedia,
  isPrivateAddress,
  PRIVATE_LINKS_ENV,
} from './fetchExternal.ts';

const PIXEL = Buffer.from('89504e470d0a1a0a', 'hex');

let origin: string;
let server: Server;

/** Stands in for the internet: one link that answers, one that 404s, one that hangs. */
function startServer(): Promise<void> {
  server = createServer((req, res) => {
    const path = (req.url ?? '').split('?')[0];
    if (path === '/picture') {
      res.writeHead(200, { 'content-type': 'image/png' }).end(PIXEL);
      return;
    }
    if (path === '/silence') return;
    if (path === '/hop') {
      res.writeHead(302, { location: '/picture' }).end();
      return;
    }
    res.writeHead(404).end();
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      resolve();
    });
  });
}

/** The fixture ships one unreachable link of its own; these tests supply their own. */
function packWithLinks(...urls: string[]) {
  const items = urls.map((url) => `<item type="image">${url}</item>`).join('');
  return parsePackage(
    SAMPLE_PACK_XML.replace(
      '<item type="image">https://example.com/from-the-internet.jpg</item>',
      items,
    ),
  );
}

// The stand-in internet is on this machine: the tests let links reach it, as a server on a LAN
// may, except where they check that a link can't.
beforeAll(async () => {
  process.env[PRIVATE_LINKS_ENV] = 'allow';
  await startServer();
});
afterAll(async () => {
  delete process.env[PRIVATE_LINKS_ENV];
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

/** Runs `check` with links kept to the open internet, as a server is by default. */
async function withPrivateRefused(check: () => Promise<void>): Promise<void> {
  delete process.env[PRIVATE_LINKS_ENV];
  try {
    await check();
  } finally {
    process.env[PRIVATE_LINKS_ENV] = 'allow';
  }
}

describe('fetchExternalMedia', () => {
  it('downloads a link and names the file by its contents', async () => {
    const outcome = await fetchExternalMedia(packWithLinks(`${origin}/picture`));

    expect(outcome.failed).toEqual([]);
    expect(outcome.fetched).toHaveLength(1);
    expect(outcome.fetched[0]?.entry).toMatch(/^Images\/[0-9a-f]{16}\.png$/);
    expect(outcome.fetched[0]?.bytes.equals(PIXEL)).toBe(true);
  });

  it('reports a link that answers with an error, and keeps going', async () => {
    const outcome = await fetchExternalMedia(
      packWithLinks(`${origin}/picture`, `${origin}/missing`),
    );

    expect(outcome.fetched).toHaveLength(1);
    expect(outcome.failed).toEqual([
      { url: `${origin}/missing`, reason: 'the server answered 404' },
    ]);
  });

  it('gives the same file the same name twice', async () => {
    const first = await fetchExternalMedia(packWithLinks(`${origin}/picture`));
    const second = await fetchExternalMedia(packWithLinks(`${origin}/picture?v=2`));

    expect(second.fetched[0]?.fileName).toBe(first.fetched[0]?.fileName);
  });

  it('follows a redirect to the file', async () => {
    const outcome = await fetchExternalMedia(packWithLinks(`${origin}/hop`));

    expect(outcome.fetched[0]?.bytes.equals(PIXEL)).toBe(true);
  });

  it('stops downloading once the links come to what the pack may hold', async () => {
    const outcome = await fetchExternalMedia(
      packWithLinks(`${origin}/picture`, `${origin}/picture?v=2`),
      { parallel: 1, totalBytes: 1 },
    );

    expect(outcome.fetched).toHaveLength(1);
    expect(outcome.failed).toEqual([
      { url: `${origin}/picture?v=2`, reason: "the pack's links come to more than it may hold" },
    ]);
  });
});

describe('a link into a private network', () => {
  it('is refused, by address or by a name that resolves inside', async () => {
    const port = new URL(origin).port;

    await withPrivateRefused(async () => {
      await expect(downloadLink(`http://127.0.0.1:${port}/picture`)).rejects.toThrow(
        'it points inside a private network',
      );
      await expect(downloadLink(`http://localhost:${port}/picture`)).rejects.toThrow(
        'it points inside a private network',
      );
      await expect(downloadLink(`http://[::1]:${port}/picture`)).rejects.toThrow(
        'it points inside a private network',
      );
    });
  });

  it('tells the inside from the open internet', () => {
    const inside = ['10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '::1', 'fd00::1'];
    const outside = ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111'];

    expect(inside.filter((address) => !isPrivateAddress(address))).toEqual([]);
    expect(outside.filter(isPrivateAddress)).toEqual([]);
    expect(isPrivateAddress('::ffff:127.0.0.1')).toBe(true);
  });
});
