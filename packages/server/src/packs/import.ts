import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import {
  buildReport,
  fingerprintSource,
  type ImportReport,
  type Pack,
  type PackSummary,
  parsePackage,
  rewriteUrlsToFiles,
  summarise,
} from '@svoyak/siq';
import yauzl, { type Entry } from 'yauzl-promise';
import { packPath, packSummaryPath, packsDir, uploadsDir } from '../storage/paths.ts';
import { type FetchedFile, fetchExternalMedia } from './fetchExternal.ts';
import { isPlayable, matchUpload, type StoredPack } from './registry.ts';
import { rewriteArchive } from './rewriteArchive.ts';

/** Bigger than any pack seen in the wild, and small enough that a stray upload can't
 *  fill the disk. Packs are 30–150 MB in practice. */
export const MAX_PACK_BYTES = 200 * 1024 * 1024;

/** The questions themselves: the biggest real packs' `content.xml` is a few megabytes. A
 *  bigger one is a zip bomb — a few kilobytes that unpack into gigabytes in memory. */
export const MAX_CONTENT_XML_BYTES = 32 * 1024 * 1024;
/** Far more files than any pack has; every file is looked through to serve one. */
export const MAX_PACK_ENTRIES = 20_000;

export class PackTooLargeError extends Error {}

export interface ImportedPack {
  /** SHA-256 of the pack the game will play. */
  packId: string;
  /** SHA-256 of the file the host uploaded. The two differ when links were pulled in,
   *  and this is what a later re-upload is matched against (D-47). */
  sourceId: string;
  /** The pack's skeleton, for recognising the same pack re-exported (D-47). */
  fingerprint: string;
  fileName: string;
  bytes: number;
  summary: PackSummary;
  report: ImportReport;
  /** Set when the server already had this pack. `file` means the very same bytes, and
   *  nothing was imported a second time; `questions` means a different file with the
   *  same questions — a re-export (D-47). */
  knownAs?: { how: 'file' | 'questions'; fileName: string; packId: string; storedAt: number };
}

interface ArchiveContents {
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
async function readArchive(path: string): Promise<ArchiveContents> {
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

      if (entry.filename.toLowerCase() === 'content.xml') {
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

/** Streams the upload to a temporary file while hashing it, so nothing is ever held in
 *  memory and a half-finished upload never becomes a stored pack. */
async function receive(body: AsyncIterable<Uint8Array>, temporaryPath: string) {
  const hash = createHash('sha256');
  let bytes = 0;

  const file = createWriteStream(temporaryPath);
  await pipeline(
    (async function* () {
      for await (const chunk of body) {
        bytes += chunk.byteLength;
        if (bytes > MAX_PACK_BYTES) throw new PackTooLargeError('Pack is larger than 200 MB.');
        hash.update(chunk);
        yield chunk;
      }
    })(),
    file,
  );

  return { bytes, digest: hash.digest('hex') };
}

async function hashFile(path: string): Promise<string> {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}

interface Playable {
  path: string;
  pack: Pack;
  contents: ArchiveContents;
  fetched: FetchedFile[];
  failed: ImportReport['failed'];
}

/** Pulls a pack's internet links inside it, if it has any, and hands back the pack the
 *  game will actually play (D-46). A pack with no links is played as it arrived. */
async function makePlayable(
  uploadedPath: string,
  pack: Pack,
  contents: ArchiveContents,
): Promise<Playable> {
  const outcome = await fetchExternalMedia(pack);
  if (outcome.fetched.length === 0) {
    return { path: uploadedPath, pack, contents, fetched: [], failed: outcome.failed };
  }

  const rewrittenPath = `${uploadedPath}.rewritten`;
  const contentXml = rewriteUrlsToFiles(contents.contentXml, outcome.fetched);
  await rewriteArchive(uploadedPath, rewrittenPath, contentXml, outcome.fetched);
  await rm(uploadedPath, { force: true });

  const rewrittenContents = await readArchive(rewrittenPath);
  return {
    path: rewrittenPath,
    pack: parsePackage(rewrittenContents.contentXml),
    contents: rewrittenContents,
    fetched: outcome.fetched,
    failed: outcome.failed,
  };
}

/** Takes an uploaded `.siq`, stores what the game will play, and answers with everything
 *  the host needs to decide. Nothing here rejects a pack for its contents: problems are
 *  reported, never enforced. */
export async function importPack(
  fileName: string,
  body: AsyncIterable<Uint8Array>,
): Promise<ImportedPack> {
  await mkdir(uploadsDir(), { recursive: true });
  await mkdir(packsDir(), { recursive: true });

  const uploadedPath = `${uploadsDir()}/${crypto.randomUUID()}.siq`;
  let received: { bytes: number; digest: string };
  try {
    received = await receive(body, uploadedPath);
  } catch (error) {
    await rm(uploadedPath, { force: true });
    throw error;
  }

  // The same file again is not imported again: its media has already been pulled in and
  // its archive is already on disk, which for a 150 MB pack is the difference between
  // instant and a minute.
  const sameFile = matchUpload(received.digest);
  if (sameFile?.how === 'file' && isPlayable(sameFile.pack.packId)) {
    await rm(uploadedPath, { force: true });
    return {
      ...sameFile.pack,
      fileName,
      knownAs: {
        how: 'file',
        fileName: sameFile.pack.fileName,
        packId: sameFile.pack.packId,
        storedAt: sameFile.pack.storedAt,
      },
    };
  }

  let playable: Playable | undefined;
  try {
    const contents = await readArchive(uploadedPath);
    playable = await makePlayable(uploadedPath, parsePackage(contents.contentXml), contents);
    const rewritten = playable.path !== uploadedPath;

    const fingerprint = createHash('sha256').update(fingerprintSource(playable.pack)).digest('hex');
    // A pack exported again from the same questions is a different file with the same
    // game in it. The host is told, and decides for themselves.
    const sameQuestions = matchUpload(received.digest, fingerprint);

    const imported: ImportedPack = {
      packId: rewritten ? await hashFile(playable.path) : received.digest,
      sourceId: received.digest,
      fingerprint,
      fileName,
      bytes: rewritten ? (await stat(playable.path)).size : received.bytes,
      summary: summarise(playable.pack),
      report: {
        ...buildReport(playable.pack, playable.contents.entries, playable.contents.sizes),
        fetched: playable.fetched.map((file) => ({ url: file.url, entry: file.entry })),
        failed: playable.failed,
      },
      ...(sameQuestions?.how === 'questions'
        ? {
            knownAs: {
              how: 'questions' as const,
              fileName: sameQuestions.pack.fileName,
              packId: sameQuestions.pack.packId,
              storedAt: sameQuestions.pack.storedAt,
            },
          }
        : {}),
    };

    const now = Date.now();
    const stored: StoredPack = { ...imported, storedAt: now, lastUsedAt: now };
    await rename(playable.path, packPath(imported.packId));
    await writeFile(packSummaryPath(imported.packId), JSON.stringify(stored, null, 2));
    return imported;
  } catch (error) {
    await rm(uploadedPath, { force: true });
    if (playable) await rm(playable.path, { force: true });
    throw error;
  }
}

/** Opens a stored pack for reading, for whoever serves its media later. */
export function openStoredPack(packId: string) {
  return createReadStream(packPath(packId));
}
