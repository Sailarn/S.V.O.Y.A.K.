import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ZipFormatError } from './format.ts';
import { readZipEntry, readZipIndex } from './readZip.ts';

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
