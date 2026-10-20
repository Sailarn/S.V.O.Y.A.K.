import { upgradeLegacyXml } from '../legacy/upgradeXml.ts';
import { PackParseError, SUPPORTED_FORMAT } from '../parse.ts';
import { readZipEntry, readZipIndex, type ZipEntry } from '../zip/readZip.ts';
import { writeZip, type ZipPart } from '../zip/writeZip.ts';
import { entryNameOf, pathOfEntry } from './manifest.ts';
import { parseXml, rootOf, serializeXml, type XmlDocument } from './xmlTree.ts';

/** The entry every pack keeps its questions in. */
export const CONTENT_ENTRY = 'content.xml';

/** A pack written by a newer SIGame than the editor reads. */
export class PackTooNewError extends PackParseError {}

const BYTE_ORDER_MARK = '\uFEFF';

/** A pack opened for editing: its archive, untouched, and its `content.xml` as a tree. */
export interface SiqFile {
  archive: Blob;
  entries: ZipEntry[];
  document: XmlDocument;
  /** `content.xml` began with a byte-order mark; an edited one is written with it too. */
  byteOrderMark: boolean;
  /** Written in a format older than 5 and converted on opening: saving writes today's
   *  format, so the file changes even with no edit (D-114). */
  upgraded: boolean;
}

function formatVersion(document: XmlDocument): number {
  const written = rootOf(document).attributes.find((attribute) => attribute.name === 'version');
  const version = Number(written?.value);
  return Number.isFinite(version) ? version : 0;
}

/** Opens a `.siq`. Reads its list of files and its `content.xml`; media stays in the
 *  archive until asked for. */
export async function openSiq(archive: Blob): Promise<SiqFile> {
  const entries = await readZipIndex(archive);
  const content = entries.find((entry) => entry.name === CONTENT_ENTRY);
  if (!content) throw new PackParseError('This is not a pack: it has no content.xml.');

  // Decoded with the mark kept, so it can be written back the way it came.
  const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(
    await readZipEntry(archive, content),
  );
  const byteOrderMark = text.startsWith(BYTE_ORDER_MARK);
  const xml = byteOrderMark ? text.slice(BYTE_ORDER_MARK.length) : text;

  const read = parseXml(xml);
  const version = formatVersion(read);
  if (version > SUPPORTED_FORMAT) {
    throw new PackTooNewError(
      `Pack format version ${version} is newer than this editor supports (${SUPPORTED_FORMAT}).`,
    );
  }
  const upgraded = version < SUPPORTED_FORMAT;
  const document = upgraded ? parseXml(upgradeLegacyXml(xml)) : read;
  return { archive, entries, document, byteOrderMark, upgraded };
}

/** The pack as a new `.siq`, with `document` as its `content.xml`. Every other file is
 *  copied untouched; `content.xml` too, unless the document was edited (a new tree, the
 *  editor never changes one in place) or converted from an old format. `added` are new
 *  files, by their path in the pack (`Images/boat.png`), written under SIGame's escaped
 *  entry names (D-120); `removed` are paths left out (D-121). */
export async function saveSiq(
  file: SiqFile,
  document: XmlDocument,
  added: ReadonlyMap<string, Blob> = new Map(),
  removed: ReadonlySet<string> = new Set(),
): Promise<Blob> {
  const rewrite = file.upgraded || document !== file.document;
  const xml = `${file.byteOrderMark ? BYTE_ORDER_MARK : ''}${serializeXml(document)}`;
  // An added file at a saved one's path replaces it: one entry each, or a reader takes the old.
  const kept = file.entries
    .filter((entry) => !removed.has(pathOfEntry(entry.name)) && !added.has(pathOfEntry(entry.name)))
    .map(
      (entry): ZipPart =>
        entry.name === CONTENT_ENTRY && rewrite
          ? {
              kind: 'new',
              name: CONTENT_ENTRY,
              bytes: new TextEncoder().encode(xml),
              modified: new Date(),
            }
          : { kind: 'copy', archive: file.archive, entry },
    );
  const newFiles = await Promise.all(
    [...added].map(
      async ([path, blob]): Promise<ZipPart> => ({
        kind: 'new',
        name: entryNameOf(path),
        bytes: new Uint8Array(await blob.arrayBuffer()),
        modified: new Date(),
      }),
    ),
  );
  return writeZip([...kept, ...newFiles]);
}
