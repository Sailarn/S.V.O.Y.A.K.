import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { SAMPLE_PACK_XML } from '@svoyak/siq/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PRIVATE_LINKS_ENV } from './fetchExternal.ts';
import {
  importPack,
  MAX_CONTENT_XML_BYTES,
  MAX_PACK_BYTES,
  MAX_PACK_ENTRIES,
  openStoredPack,
  PackTooLargeError,
} from './import.ts';

const workspace = mkdtempSync(join(tmpdir(), 'svoyak-packs-'));

/** Builds a real `.siq`: a zip with content.xml and one media file. */
function buildArchive(contentXml: string = SAMPLE_PACK_XML): Buffer {
  const build = mkdtempSync(join(tmpdir(), 'svoyak-build-'));
  writeFileSync(join(build, 'content.xml'), contentXml);
  execFileSync('mkdir', ['-p', join(build, 'Images')]);
  writeFileSync(join(build, 'Images', 'i (1).jpg'), 'not really a jpeg');
  execFileSync('zip', ['-q', '-r', join(build, 'pack.siq'), 'content.xml', 'Images'], {
    cwd: build,
  });
  return readFileSync(join(build, 'pack.siq'));
}

const PIXEL = Buffer.from('89504e470d0a1a0a', 'hex');
let origin: string;
let stubInternet: Server;

beforeAll(async () => {
  process.env.SVOYAK_DATA_DIR = workspace;
  // The stub internet is on this machine, which links may reach only when the server says.
  process.env[PRIVATE_LINKS_ENV] = 'allow';
  stubInternet = createServer((req, res) => {
    if ((req.url ?? '').startsWith('/picture')) {
      res.writeHead(200, { 'content-type': 'image/png' }).end(PIXEL);
      return;
    }
    res.writeHead(500).end();
  });
  await new Promise<void>((resolve) => {
    stubInternet.listen(0, '127.0.0.1', () => {
      origin = `http://127.0.0.1:${(stubInternet.address() as AddressInfo).port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  delete process.env[PRIVATE_LINKS_ENV];
  rmSync(workspace, { recursive: true, force: true });
  await new Promise<void>((resolve) => stubInternet.close(() => resolve()));
});

describe('importPack', () => {
  it('stores the pack and reports what it contains', async () => {
    const archive = buildArchive();

    const imported = await importPack('sample.siq', Readable.from(archive));

    expect(imported.fileName).toBe('sample.siq');
    expect(imported.bytes).toBe(archive.byteLength);
    expect(imported.packId).toMatch(/^[0-9a-f]{64}$/);
    expect(imported.summary.name).toBe('Sample pack');
    expect(imported.summary.questions).toBe(9);
  });

  it('reports missing and external media without refusing the pack', async () => {
    const imported = await importPack('sample.siq', Readable.from(buildArchive()));

    expect(imported.report.missing.map((item) => item.path)).toContain('Video/відповідь.mp4');
    expect(imported.report.external).toHaveLength(1);
  });

  it('gives the same pack the same id twice', async () => {
    // The same bytes, not merely the same questions: a zip carries the time it was
    // built, so rebuilding it would be a different file and rightly a different id.
    const archive = buildArchive();

    const first = await importPack('a.siq', Readable.from(archive));
    const second = await importPack('b.siq', Readable.from(archive));

    expect(second.packId).toBe(first.packId);
  });

  it('recognises a file it already has instead of importing it again', async () => {
    const archive = buildArchive();
    const first = await importPack('a.siq', Readable.from(archive));

    const again = await importPack('same-again.siq', Readable.from(archive));

    expect(again.knownAs).toMatchObject({ how: 'file', packId: first.packId });
    // The upload keeps the name it arrived under, whatever the stored copy was called.
    expect(again.fileName).toBe('same-again.siq');
  });

  it('refuses a file that is not a pack', async () => {
    await expect(importPack('notes.txt', Readable.from(Buffer.from('hello')))).rejects.toThrow();
  });

  it('stops an upload that runs past the size limit', async () => {
    const tooBig = Readable.from(
      (function* () {
        for (let sent = 0; sent <= MAX_PACK_BYTES; sent += 1024 * 1024) {
          yield Buffer.alloc(1024 * 1024);
        }
      })(),
    );

    await expect(importPack('huge.siq', tooBig)).rejects.toThrow(PackTooLargeError);
  });

  it('refuses questions that unpack past the cap — a zip bomb — before holding them', async () => {
    const bomb = SAMPLE_PACK_XML.replace(
      '<rounds>',
      `<!--${' '.repeat(MAX_CONTENT_XML_BYTES)}--><rounds>`,
    );

    await expect(importPack('bomb.siq', Readable.from(buildArchive(bomb)))).rejects.toThrow(
      PackTooLargeError,
    );
  });

  it('refuses a pack of more files than any pack has', async () => {
    const build = mkdtempSync(join(tmpdir(), 'svoyak-build-'));
    writeFileSync(join(build, 'content.xml'), SAMPLE_PACK_XML);
    execFileSync('mkdir', ['-p', join(build, 'Images')]);
    for (let index = 0; index <= MAX_PACK_ENTRIES; index += 1) {
      writeFileSync(join(build, 'Images', `${index}.jpg`), '');
    }
    execFileSync('zip', ['-q', '-r', '-0', join(build, 'pack.siq'), 'content.xml', 'Images'], {
      cwd: build,
    });

    await expect(
      importPack('many.siq', Readable.from(readFileSync(join(build, 'pack.siq')))),
    ).rejects.toThrow(PackTooLargeError);
  });

  it('pulls a link into the pack, so the game plays no urls', async () => {
    const withLink = SAMPLE_PACK_XML.replace(
      '<item type="image">https://example.com/from-the-internet.jpg</item>',
      `<item type="image">${origin}/picture.png</item>`,
    );

    const imported = await importPack('linked.siq', Readable.from(buildArchive(withLink)));

    expect(imported.report.fetched).toHaveLength(1);
    expect(imported.report.external).toEqual([]);
    expect(imported.packId).not.toBe(imported.sourceId);
    expect(imported.report.fetched[0]?.entry).toMatch(/^Images\//);
  });

  it('keeps a link that will not download, and says why', async () => {
    const withDeadLink = SAMPLE_PACK_XML.replace(
      'https://example.com/from-the-internet.jpg',
      `${origin}/broken.png`,
    );

    const imported = await importPack('dead.siq', Readable.from(buildArchive(withDeadLink)));

    expect(imported.report.failed).toEqual([
      { url: `${origin}/broken.png`, reason: 'the server answered 500' },
    ]);
    expect(imported.report.external).toHaveLength(1);
    expect(imported.packId).toBe(imported.sourceId);
  });

  it('stores a pack that can be read back', async () => {
    const imported = await importPack('sample.siq', Readable.from(buildArchive()));

    const stored = openStoredPack(imported.packId);
    const chunks: Buffer[] = [];
    for await (const chunk of stored) chunks.push(chunk as Buffer);

    expect(Buffer.concat(chunks).subarray(0, 2).toString()).toBe('PK');
  });

  it('gives the same pack the same fingerprint', async () => {
    const first = await importPack('a.siq', Readable.from(buildArchive()));
    const renamed = SAMPLE_PACK_XML.replace('i (1).jpg', 'renamed.jpg');
    const second = await importPack('b.siq', Readable.from(buildArchive(renamed)));

    expect(second.fingerprint).toBe(first.fingerprint);
    expect(second.packId).not.toBe(first.packId);
  });
});
