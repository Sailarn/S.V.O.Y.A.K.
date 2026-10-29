import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { PackParseError, parsePackage } from '../parse.ts';
import { entryDataRange, readZipEntry, readZipIndex } from '../zip/readZip.ts';
import { EVERYTHING_XML } from './fixtures/everything.ts';
import { openSiq, PackTooNewError, saveSiq } from './siqFile.ts';
import { rootOf, serializeXml, type XmlDocument } from './xmlTree.ts';

const PICTURE = new Uint8Array(3000).map((_, index) => (index * 13) % 256);
const BOM = '\uFEFF';

function packOf(xml: string): Blob {
  return new Blob([
    zipSync({
      'content.xml': [strToU8(xml), { level: 6 }],
      'Images/picture.png': [PICTURE, { level: 0 }],
    }),
  ]);
}

async function contentXmlOf(archive: Blob): Promise<string> {
  const entries = await readZipIndex(archive);
  const content = entries.find((entry) => entry.name === 'content.xml');
  if (!content) throw new Error('no content.xml');
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(await readZipEntry(archive, content));
}

async function storedBytes(archive: Blob, name: string): Promise<Uint8Array> {
  const entry = (await readZipIndex(archive)).find((each) => each.name === name);
  if (!entry) throw new Error(`no ${name}`);
  const { start, end } = await entryDataRange(archive, entry);
  return new Uint8Array(await archive.slice(start, end).arrayBuffer());
}

/** The document with the root's `name` attribute changed: an edit, made the way the
 *  editor will make them — a new tree, the old one untouched. */
function renamed(document: XmlDocument, name: string): XmlDocument {
  const root = rootOf(document);
  const attributes = root.attributes.map((attribute) =>
    attribute.name === 'name' ? { ...attribute, value: name } : attribute,
  );
  return { nodes: document.nodes.map((node) => (node === root ? { ...root, attributes } : node)) };
}

describe('openSiq', () => {
  it('reads the pack’s content.xml into a tree', async () => {
    const file = await openSiq(packOf(EVERYTHING_XML));

    expect(serializeXml(file.document)).toBe(EVERYTHING_XML);
    expect(file.upgraded).toBe(false);
  });

  it('refuses an archive with no content.xml', async () => {
    const archive = new Blob([zipSync({ 'other.txt': strToU8('x') })]);

    await expect(openSiq(archive)).rejects.toThrow(PackParseError);
  });

  it('refuses a pack newer than format 5, saying so', async () => {
    const archive = packOf('<package name="Future" version="6" />');

    await expect(openSiq(archive)).rejects.toThrow(PackTooNewError);
  });

  it('converts an old pack, and says so', async () => {
    const old =
      '<package name="Old" version="4"><rounds><round name="1"><themes><theme name="T"><questions>' +
      '<question price="100"><scenario><atom>Q</atom></scenario><right><answer>A</answer></right></question>' +
      '</questions></theme></themes></round></rounds></package>';

    const file = await openSiq(packOf(old));

    expect(file.upgraded).toBe(true);
    const { formatVersion: _converted, ...converted } = parsePackage(serializeXml(file.document));
    const { formatVersion: _original, ...original } = parsePackage(old);
    expect(converted).toEqual(original);
  });
});

describe('saveSiq', () => {
  it('keeps every byte of a pack with no edits', async () => {
    const archive = packOf(EVERYTHING_XML);
    const file = await openSiq(archive);

    const saved = await saveSiq(file, file.document);

    expect(await storedBytes(saved, 'content.xml')).toEqual(
      await storedBytes(archive, 'content.xml'),
    );
    expect(await storedBytes(saved, 'Images/picture.png')).toEqual(PICTURE);
  });

  it('writes an edit, and nothing else changes', async () => {
    const file = await openSiq(packOf(EVERYTHING_XML));
    const edited = renamed(file.document, 'Renamed');

    const reopened = await openSiq(await saveSiq(file, edited));

    expect(reopened.document).toEqual(edited);
    expect(await storedBytes(await saveSiq(file, edited), 'Images/picture.png')).toEqual(PICTURE);
  });

  it('writes a converted pack even with no edits', async () => {
    const old = '<package name="Old" version="4"><rounds /></package>';
    const file = await openSiq(packOf(old));

    const saved = await saveSiq(file, file.document);

    expect(await contentXmlOf(saved)).toContain('version="5"');
  });

  it('keeps a byte-order mark the pack was written with', async () => {
    const file = await openSiq(packOf(`${BOM}${EVERYTHING_XML}`));

    const saved = await saveSiq(file, renamed(file.document, 'With mark'));

    expect((await contentXmlOf(saved)).startsWith(BOM)).toBe(true);
  });
});

describe('saving added files', () => {
  it('writes each added file under its escaped entry name', async () => {
    const file = await openSiq(packOf(EVERYTHING_XML));
    const added = new Map([['Images/моя картинка.png', new Blob([PICTURE])]]);

    const saved = await saveSiq(file, renamed(file.document, 'With a picture'), added);

    const entry = (await readZipIndex(saved)).find(
      (each) =>
        each.name ===
        'Images/%D0%BC%D0%BE%D1%8F%20%D0%BA%D0%B0%D1%80%D1%82%D0%B8%D0%BD%D0%BA%D0%B0.png',
    );
    expect(entry && (await readZipEntry(saved, entry))).toEqual(PICTURE);
  });
  it('replaces a saved file the added one has the path of — one entry, the new bytes', async () => {
    const file = await openSiq(packOf(EVERYTHING_XML));
    const newer = new Uint8Array([1, 2, 3]);

    const saved = await saveSiq(
      file,
      file.document,
      new Map([['Images/picture.png', new Blob([newer])]]),
    );

    const entries = (await readZipIndex(saved)).filter(
      (each) => each.name === 'Images/picture.png',
    );
    expect(entries).toHaveLength(1);
    expect(entries[0] && (await readZipEntry(saved, entries[0]))).toEqual(newer);
  });
});

describe('saving with files removed', () => {
  it('leaves the removed files out, and keeps the rest', async () => {
    const file = await openSiq(packOf(EVERYTHING_XML));

    const saved = await saveSiq(file, file.document, new Map(), new Set(['Images/picture.png']));

    const names = (await readZipIndex(saved)).map((entry) => entry.name);
    expect(names).toEqual(['content.xml']);
  });
});
