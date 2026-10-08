/** The zip format's record markers and the few numbers both the reader and the writer
 *  need. Only what `.siq` files use: no zip64, no encryption, no multi-disk archives. */
export const LOCAL_HEADER_SIGNATURE = 0x04034b50;
export const CENTRAL_HEADER_SIGNATURE = 0x02014b50;
export const END_RECORD_SIGNATURE = 0x06054b50;

export const LOCAL_HEADER_SIZE = 30;
export const CENTRAL_HEADER_SIZE = 46;
export const END_RECORD_SIZE = 22;

export const STORED = 0;
export const DEFLATED = 8;

/** Set when an entry's sizes and CRC follow its data instead of its header. */
export const DATA_DESCRIPTOR_FLAG = 0x0008;
/** Set when an entry's name is UTF-8. */
export const UTF8_NAME_FLAG = 0x0800;

/** A 32-bit field holding this means "see the zip64 record": archives over 4 GB. */
export const ZIP64_MARK = 0xffffffff;
/** "Version needed to extract" for plain deflate: 2.0. */
export const ZIP_VERSION = 20;

export class ZipFormatError extends Error {}

/** What a pack too large for plain zip gets: `.siq` files never need zip64. */
export function tooLargeError(): ZipFormatError {
  return new ZipFormatError('Archives over 4 GB are not supported.');
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let value = n;
    for (let bit = 0; bit < 8; bit++) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[n] = value >>> 0;
  }
  return table;
})();

/** The CRC-32 every zip entry carries. */
export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** A moment as zip stores it: local time, to two seconds. */
export function dosDateTime(moment: Date): { time: number; date: number } {
  return {
    time: (moment.getHours() << 11) | (moment.getMinutes() << 5) | (moment.getSeconds() >> 1),
    date: ((moment.getFullYear() - 1980) << 9) | ((moment.getMonth() + 1) << 5) | moment.getDate(),
  };
}
