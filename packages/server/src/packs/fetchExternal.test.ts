import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { parsePackage, SAMPLE_PACK_XML } from '@svoyak/siq';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fetchExternalMedia } from './fetchExternal.ts';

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

beforeAll(startServer);
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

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
});
