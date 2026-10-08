import { deflateSync } from 'fflate';
import {
  CENTRAL_HEADER_SIGNATURE,
  CENTRAL_HEADER_SIZE,
  crc32,
  DATA_DESCRIPTOR_FLAG,
  DEFLATED,
  dosDateTime,
  END_RECORD_SIGNATURE,
  END_RECORD_SIZE,
  LOCAL_HEADER_SIGNATURE,
  LOCAL_HEADER_SIZE,
  STORED,
  UTF8_NAME_FLAG,
  ZIP_VERSION,
  ZIP64_MARK,
  ZipFormatError,
} from './format.ts';
import { entryDataRange, type ZipEntry } from './readZip.ts';

/** One entry of the archive being written: copied from an archive as it is, or new. */
export type ZipPart =
  | { kind: 'copy'; archive: Blob; entry: ZipEntry }
  | { kind: 'new'; name: string; bytes: Uint8Array; modified: Date };

/** What both headers of one entry say about it. */
interface EntryRecord {
  rawName: Uint8Array;
  flags: number;
  method: number;
  time: number;
  date: number;
  crc: number;
  compressedSize: number;
  size: number;
}

const names = new TextEncoder();

function localHeader(record: EntryRecord): Uint8Array<ArrayBuffer> {
  const header = new Uint8Array(LOCAL_HEADER_SIZE + record.rawName.length);
  const view = new DataView(header.buffer);
  view.setUint32(0, LOCAL_HEADER_SIGNATURE, true);
  view.setUint16(4, ZIP_VERSION, true);
  view.setUint16(6, record.flags, true);
  view.setUint16(8, record.method, true);
  view.setUint16(10, record.time, true);
  view.setUint16(12, record.date, true);
  view.setUint32(14, record.crc, true);
  view.setUint32(18, record.compressedSize, true);
  view.setUint32(22, record.size, true);
  view.setUint16(26, record.rawName.length, true);
  header.set(record.rawName, LOCAL_HEADER_SIZE);
  return header;
}

function centralHeader(record: EntryRecord, offset: number): Uint8Array<ArrayBuffer> {
  const header = new Uint8Array(CENTRAL_HEADER_SIZE + record.rawName.length);
  const view = new DataView(header.buffer);
  view.setUint32(0, CENTRAL_HEADER_SIGNATURE, true);
  view.setUint16(4, ZIP_VERSION, true);
  view.setUint16(6, ZIP_VERSION, true);
  view.setUint16(8, record.flags, true);
  view.setUint16(10, record.method, true);
  view.setUint16(12, record.time, true);
  view.setUint16(14, record.date, true);
  view.setUint32(16, record.crc, true);
  view.setUint32(20, record.compressedSize, true);
  view.setUint32(24, record.size, true);
  view.setUint16(28, record.rawName.length, true);
  view.setUint32(42, offset, true);
  header.set(record.rawName, CENTRAL_HEADER_SIZE);
  return header;
}

function endRecord(count: number, directorySize: number, directoryOffset: number) {
  const record = new Uint8Array(END_RECORD_SIZE);
  const view = new DataView(record.buffer);
  view.setUint32(0, END_RECORD_SIGNATURE, true);
  view.setUint16(8, count, true);
  view.setUint16(10, count, true);
  view.setUint32(12, directorySize, true);
  view.setUint32(16, directoryOffset, true);
  return record;
}

/** A copied entry: its headers rebuilt from its directory record (sizes now known, so no
 *  trailing descriptor), its stored bytes a slice of the old archive. */
async function copiedPart(part: Extract<ZipPart, { kind: 'copy' }>) {
  const { entry, archive } = part;
  const { start, end } = await entryDataRange(archive, entry);
  const record: EntryRecord = { ...entry, flags: entry.flags & ~DATA_DESCRIPTOR_FLAG };
  return { record, data: archive.slice(start, end) };
}

/** A new entry, deflated unless that wouldn't make it smaller (media mostly won't). */
function newPart(part: Extract<ZipPart, { kind: 'new' }>) {
  const deflated = deflateSync(part.bytes, { level: 6 });
  const compress = deflated.length < part.bytes.length;
  const data = compress ? deflated : new Uint8Array(part.bytes);
  const record: EntryRecord = {
    rawName: names.encode(part.name),
    flags: UTF8_NAME_FLAG,
    method: compress ? DEFLATED : STORED,
    ...dosDateTime(part.modified),
    crc: crc32(part.bytes),
    compressedSize: data.length,
    size: part.bytes.length,
  };
  return { record, data: new Blob([data]) };
}

/** A new archive of the given entries, in order. Nothing is held in memory but headers
 *  and new entries: copied data stays a slice of its archive until the `Blob` is written. */
export async function writeZip(parts: readonly ZipPart[]): Promise<Blob> {
  const body: BlobPart[] = [];
  const directory: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;

  for (const part of parts) {
    const { record, data } = part.kind === 'copy' ? await copiedPart(part) : newPart(part);
    const header = localHeader(record);
    directory.push(centralHeader(record, offset));
    body.push(header, data);
    offset += header.length + data.size;
    if (offset >= ZIP64_MARK) throw new ZipFormatError('Archives over 4 GB are not supported.');
  }

  const directorySize = directory.reduce((total, header) => total + header.length, 0);
  return new Blob([...body, ...directory, endRecord(parts.length, directorySize, offset)]);
}
