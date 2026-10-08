import { strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ZipFormatError } from './format.ts';
import { entryDataRange, readZipEntry, readZipIndex } from './readZip.ts';
import { writeZip } from './writeZip.ts';

const PICTURE = new Uint8Array(4096).map((_, index) => (index * 7) % 256);

/** A small pack-like archive: compressed XML, a stored "picture", a Cyrillic name. */
function sampleArchive(): Blob {
  const zipped = zipSync({
    'content.xml': [strToU8('<package name="Zip" />'), { level: 6 }],
    'Images/picture.png': [PICTURE, { level: 0 }],
    'Audio/звук.mp3': [strToU8('not really audio'), { level: 6 }],
  });
  return new Blob([zipped]);
}

describe('readZipIndex', () => {
  it('lists every entry, by name, in archive order', async () => {
    const entries = await readZipIndex(sampleArchive());

    expect(entries.map((entry) => entry.name)).toEqual([
      'content.xml',
      'Images/picture.png',
      'Audio/звук.mp3',
    ]);
  });

  it('refuses something that is not a zip', async () => {
    await expect(readZipIndex(new Blob(['plain text']))).rejects.toThrow(ZipFormatError);
  });
});

describe('readZipEntry', () => {
  it('reads a compressed entry', async () => {
    const archive = sampleArchive();
    const [content] = await readZipIndex(archive);
    if (!content) throw new Error('no entry');

    const bytes = await readZipEntry(archive, content);

    expect(new TextDecoder().decode(bytes)).toBe('<package name="Zip" />');
  });

  it('reads a stored entry', async () => {
    const archive = sampleArchive();
    const entries = await readZipIndex(archive);
    const picture = entries.find((entry) => entry.name === 'Images/picture.png');
    if (!picture) throw new Error('no picture');

    const bytes = await readZipEntry(archive, picture);

    expect(bytes).toEqual(PICTURE);
  });
});

async function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

describe('writeZip', () => {
  it('writes an archive another zip reader opens, entries in the given order', async () => {
    const archive = sampleArchive();
    const entries = await readZipIndex(archive);

    const written = await writeZip([
      { kind: 'new', name: 'first.txt', bytes: strToU8('new text'), modified: new Date() },
      ...entries.map((entry) => ({ kind: 'copy' as const, archive, entry })),
    ]);

    const opened = unzipSync(await bytesOf(written));
    expect(Object.keys(opened)).toEqual([
      'first.txt',
      'content.xml',
      'Images/picture.png',
      'Audio/звук.mp3',
    ]);
    expect(new TextDecoder().decode(opened['first.txt'])).toBe('new text');
    expect(opened['Images/picture.png']).toEqual(PICTURE);
  });

  it('copies an entry’s stored bytes without touching them', async () => {
    const archive = sampleArchive();
    const entries = await readZipIndex(archive);

    const written = await writeZip(
      entries.map((entry) => ({ kind: 'copy' as const, archive, entry })),
    );

    const copied = await readZipIndex(written);
    for (const [index, entry] of entries.entries()) {
      const twin = copied[index];
      if (!twin) throw new Error(`entry ${index} missing`);
      const before = await entryDataRange(archive, entry);
      const after = await entryDataRange(written, twin);
      expect(await bytesOf(written.slice(after.start, after.end))).toEqual(
        await bytesOf(archive.slice(before.start, before.end)),
      );
      expect(twin).toMatchObject({ name: entry.name, crc: entry.crc, method: entry.method });
    }
  });

  it('stores a new entry that doesn’t compress, and compresses one that does', async () => {
    const noise = crypto.getRandomValues(new Uint8Array(2048));
    const text = strToU8('a'.repeat(2048));

    const written = await writeZip([
      { kind: 'new', name: 'noise.bin', bytes: noise, modified: new Date() },
      { kind: 'new', name: 'text.txt', bytes: text, modified: new Date() },
    ]);

    const [stored, compressed] = await readZipIndex(written);
    expect(stored?.method).toBe(0);
    expect(compressed?.method).toBe(8);
    expect(await readZipEntry(written, stored ?? entryMissing())).toEqual(noise);
  });
});

function entryMissing(): never {
  throw new Error('entry missing');
}
