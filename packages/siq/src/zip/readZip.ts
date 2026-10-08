import { inflateSync } from 'fflate';
import {
  CENTRAL_HEADER_SIGNATURE,
  CENTRAL_HEADER_SIZE,
  DEFLATED,
  END_RECORD_SIGNATURE,
  END_RECORD_SIZE,
  LOCAL_HEADER_SIGNATURE,
  LOCAL_HEADER_SIZE,
  STORED,
  ZIP64_MARK,
  ZipFormatError,
} from './format.ts';

/** One file in an archive, as its directory describes it. */
export interface ZipEntry {
  name: string;
  /** The name's bytes as stored: an entry copied into a new archive keeps them exactly. */
  rawName: Uint8Array;
  flags: number;
  method: number;
  time: number;
  date: number;
  crc: number;
  compressedSize: number;
  size: number;
  /** Where the entry's local header starts in the archive. */
  headerOffset: number;
}

/** The longest comment a zip may end with, which the end record can hide behind. */
const MAX_COMMENT_LENGTH = 0xffff;

const names = new TextDecoder('utf-8');

async function viewOf(archive: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await archive.slice(start, end).arrayBuffer());
}

function endRecordOffset(tail: DataView): number {
  for (let offset = tail.byteLength - END_RECORD_SIZE; offset >= 0; offset--) {
    if (tail.getUint32(offset, true) === END_RECORD_SIGNATURE) return offset;
  }
  throw new ZipFormatError('This is not a zip archive.');
}

function entryAt(directory: DataView, at: number): ZipEntry {
  if (directory.getUint32(at, true) !== CENTRAL_HEADER_SIGNATURE) {
    throw new ZipFormatError('The archive’s list of files is damaged.');
  }
  const nameLength = directory.getUint16(at + 28, true);
  const rawName = new Uint8Array(
    directory.buffer,
    directory.byteOffset + at + CENTRAL_HEADER_SIZE,
    nameLength,
  ).slice();
  const entry: ZipEntry = {
    name: names.decode(rawName),
    rawName,
    flags: directory.getUint16(at + 8, true),
    method: directory.getUint16(at + 10, true),
    time: directory.getUint16(at + 12, true),
    date: directory.getUint16(at + 14, true),
    crc: directory.getUint32(at + 16, true),
    compressedSize: directory.getUint32(at + 20, true),
    size: directory.getUint32(at + 24, true),
    headerOffset: directory.getUint32(at + 42, true),
  };
  if ([entry.compressedSize, entry.size, entry.headerOffset].includes(ZIP64_MARK)) {
    throw new ZipFormatError('Archives over 4 GB are not supported.');
  }
  return entry;
}

function entryLength(directory: DataView, at: number): number {
  return (
    CENTRAL_HEADER_SIZE +
    directory.getUint16(at + 28, true) +
    directory.getUint16(at + 30, true) +
    directory.getUint16(at + 32, true)
  );
}

/** The archive's list of files. Reads only its tail and its directory. */
export async function readZipIndex(archive: Blob): Promise<ZipEntry[]> {
  const tailStart = Math.max(0, archive.size - END_RECORD_SIZE - MAX_COMMENT_LENGTH);
  const tail = await viewOf(archive, tailStart, archive.size);
  const end = endRecordOffset(tail);
  const count = tail.getUint16(end + 10, true);
  const directorySize = tail.getUint32(end + 12, true);
  const directoryOffset = tail.getUint32(end + 16, true);
  if (directoryOffset === ZIP64_MARK) {
    throw new ZipFormatError('Archives over 4 GB are not supported.');
  }

  const directory = await viewOf(archive, directoryOffset, directoryOffset + directorySize);
  const entries: ZipEntry[] = [];
  let at = 0;
  for (let index = 0; index < count; index++) {
    entries.push(entryAt(directory, at));
    at += entryLength(directory, at);
  }
  return entries;
}

/** Where an entry's stored (maybe compressed) bytes lie in the archive. */
export async function entryDataRange(
  archive: Blob,
  entry: ZipEntry,
): Promise<{ start: number; end: number }> {
  const header = await viewOf(archive, entry.headerOffset, entry.headerOffset + LOCAL_HEADER_SIZE);
  if (header.getUint32(0, true) !== LOCAL_HEADER_SIGNATURE) {
    throw new ZipFormatError(`${entry.name}: its header is damaged.`);
  }
  const start =
    entry.headerOffset +
    LOCAL_HEADER_SIZE +
    header.getUint16(26, true) +
    header.getUint16(28, true);
  return { start, end: start + entry.compressedSize };
}

/** One entry's bytes, uncompressed. */
export async function readZipEntry(archive: Blob, entry: ZipEntry): Promise<Uint8Array> {
  const { start, end } = await entryDataRange(archive, entry);
  const stored = new Uint8Array(await archive.slice(start, end).arrayBuffer());
  if (entry.method === STORED) return stored;
  if (entry.method === DEFLATED) return inflateSync(stored);
  throw new ZipFormatError(`${entry.name}: compression method ${entry.method} is not supported.`);
}
