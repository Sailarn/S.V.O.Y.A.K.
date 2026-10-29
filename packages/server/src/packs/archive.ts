import { CONTENT_ENTRY } from '@svoyak/siq';
import yauzl, { type Entry } from 'yauzl-promise';

// What the server reads out of an uploaded pack's archive, within caps a stranger's file
// can't get past.

/** The questions themselves: the biggest real packs' `content.xml` is a few megabytes. A
 *  bigger one is a zip bomb — a few kilobytes that unpack into gigabytes in memory. */
export const MAX_CONTENT_XML_BYTES = 32 * 1024 * 1024;
/** Far more files than any pack has; every file is looked through to serve one. */
export const MAX_PACK_ENTRIES = 20_000;

export class PackTooLargeError extends Error {}

export interface ArchiveContents {
  contentXml: string;
  entries: string[];
  sizes: Map<string, number>;
}

/** The pack's questions, refused the moment they unpack past the cap — whatever the
 *  archive claims their size is. */
async function readContentXml(entry: Entry): Promise<string> {
  const tooLarge = () =>
    new PackTooLargeError(
      `The pack's content.xml unpacks to more than ${MAX_CONTENT_XML_BYTES / 1024 / 1024} MB.`,
    );
  if (entry.uncompressedSize > MAX_CONTENT_XML_BYTES) throw tooLarge();
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of await entry.openReadStream()) {
    total += (chunk as Buffer).byteLength;
    if (total > MAX_CONTENT_XML_BYTES) throw tooLarge();
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** Reads what the reader needs out of the archive, without extracting the media: a pack
 *  is mostly media, and copying 150 MB to read 80 KB of XML would be wasteful. */
export async function readArchive(path: string): Promise<ArchiveContents> {
  const zip = await yauzl.open(path);
  try {
    const entries: string[] = [];
    const sizes = new Map<string, number>();
    let contentXml: string | undefined;

    for await (const entry of zip) {
      if (entry.filename.endsWith('/')) continue;
      entries.push(entry.filename);
      if (entries.length > MAX_PACK_ENTRIES) {
        throw new PackTooLargeError(`The pack holds more than ${MAX_PACK_ENTRIES} files.`);
      }
      sizes.set(entry.filename, entry.uncompressedSize);

      if (entry.filename.toLowerCase() === CONTENT_ENTRY) {
        contentXml = await readContentXml(entry);
      }
    }

    if (contentXml === undefined) {
      throw new Error('This file has no content.xml, so it is not a question pack.');
    }
    return { contentXml, entries, sizes };
  } finally {
    await zip.close();
  }
}
