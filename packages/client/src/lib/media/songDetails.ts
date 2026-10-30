// A song's artist and title, read off the file for the editor to fill in: its ID3v2 tag (what
// almost every MP3 carries), or else its name, when it reads «Artist - Title». Nothing is ever
// guessed beyond that; a field left empty is the author's to fill.

export interface SongDetails {
  artist?: string;
  title?: string;
}

const HEADER_BYTES = 10;
/** Past this, a tag is mostly its cover picture: the words come first or not at all. */
const MOST_TAG_BYTES = 8 * 1024 * 1024;

/** A size written in `length` whole bytes, the first the highest. */
function plainSize(bytes: Uint8Array, at: number, length: number): number {
  let size = 0;
  for (let index = 0; index < length; index++) size = size * 256 + (bytes[at + index] ?? 0);
  return size;
}

/** A size written in four bytes of seven bits each, as the tag's header and ID3v2.4 write it. */
function synchsafeSize(bytes: Uint8Array, at: number): number {
  let size = 0;
  for (let index = 0; index < 4; index++) size = size * 128 + ((bytes[at + index] ?? 0) & 0x7f);
  return size;
}

/** Each tag version's frame layout: the ids of the two frames wanted, the lengths in a frame's
 *  header, and how its size is written. */
const LAYOUTS = {
  2: {
    artist: 'TP1',
    title: 'TT2',
    idBytes: 3,
    sizeBytes: 3,
    flagBytes: 0,
    sizeOf: (bytes: Uint8Array, at: number) => plainSize(bytes, at, 3),
  },
  3: {
    artist: 'TPE1',
    title: 'TIT2',
    idBytes: 4,
    sizeBytes: 4,
    flagBytes: 2,
    sizeOf: (bytes: Uint8Array, at: number) => plainSize(bytes, at, 4),
  },
  4: {
    artist: 'TPE1',
    title: 'TIT2',
    idBytes: 4,
    sizeBytes: 4,
    flagBytes: 2,
    sizeOf: synchsafeSize,
  },
} as const;

/** ID3's text encodings, by the byte that starts a text frame. */
const ENCODINGS = ['iso-8859-1', 'utf-16', 'utf-16be', 'utf-8'] as const;

const EXTENDED_HEADER = 0x40;

function textOf(body: Uint8Array): string {
  const encoding = ENCODINGS[body[0] ?? 0] ?? 'iso-8859-1';
  const values = new TextDecoder(encoding).decode(body.subarray(1)).split('\0');
  return values
    .map((value) => value.trim())
    .filter(Boolean)
    .join(', ');
}

/** Where the frames start: after the header, and the extended header when there is one. */
function framesStart(bytes: Uint8Array, version: 2 | 3 | 4): number {
  if (((bytes[5] ?? 0) & EXTENDED_HEADER) === 0 || version === 2) return HEADER_BYTES;
  const size = LAYOUTS[version].sizeOf(bytes, HEADER_BYTES);
  // ID3v2.4 counts the extended header's own size bytes in it; ID3v2.3 does not.
  return HEADER_BYTES + (version === 4 ? size : size + 4);
}

/** The artist and the title in the ID3v2 tag at the start of `bytes`; whatever of them it
 *  holds, nothing when there is no tag. */
export function detailsOfTags(bytes: Uint8Array): SongDetails {
  const tagged = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
  const version = bytes[3];
  if (!tagged || (version !== 2 && version !== 3 && version !== 4)) return {};
  const layout = LAYOUTS[version];
  const end = Math.min(bytes.length, HEADER_BYTES + synchsafeSize(bytes, 6));
  const frameHeader = layout.idBytes + layout.sizeBytes + layout.flagBytes;
  const details: SongDetails = {};
  let at = framesStart(bytes, version);

  while (at + frameHeader <= end && bytes[at] !== 0) {
    const id = String.fromCharCode(...bytes.subarray(at, at + layout.idBytes));
    const size = layout.sizeOf(bytes, at + layout.idBytes);
    const bodyStart = at + frameHeader;
    if (size === 0 || bodyStart + size > end) break;
    const body = bytes.subarray(bodyStart, bodyStart + size);
    if (id === layout.artist) details.artist = textOf(body);
    if (id === layout.title) details.title = textOf(body);
    at = bodyStart + size;
  }
  return Object.fromEntries(Object.entries(details).filter(([, text]) => text));
}

/** A track number in front of a name: «07.», «3)», «01 -» — never the number a name starts
 *  with («50 Cent»). */
const TRACK_NUMBER = /^(\d{1,3}[.)]|0\d\s+[-–—]?)\s*/;
/** What a download leaves on a name: «[Channel]», «(mp3cut.net)». */
const NAME_NOISE = /\s*(\[[^\]]*\]|\([^)]*\.(?:com|net|org|ru|ua|io|me)\))/gi;
/** «Artist - Title», any dash, spaced. */
const ARTIST_TITLE = /^(.+?)\s+[-–—]\s+(.+)$/;

/** The artist and the title in a file's name, when it reads «Artist - Title». */
export function detailsOfFileName(fileName: string): SongDetails {
  const base = fileName.slice(fileName.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');
  const spaced = base.replaceAll('_', ' ').replace(TRACK_NUMBER, '').replace(NAME_NOISE, '').trim();
  const [, artist, title] = ARTIST_TITLE.exec(spaced) ?? [];
  if (!artist || !title) return {};
  return { artist: artist.trim(), title: title.trim() };
}

/** A song file's artist and title: its tag's, each one it lacks from the file's name. */
export async function readSongDetails(file: Blob, fileName: string): Promise<SongDetails> {
  const header = new Uint8Array(await file.slice(0, HEADER_BYTES).arrayBuffer());
  const tagBytes = Math.min(HEADER_BYTES + synchsafeSize(header, 6), MOST_TAG_BYTES);
  const tags = detailsOfTags(new Uint8Array(await file.slice(0, tagBytes).arrayBuffer()));
  return { ...detailsOfFileName(fileName), ...tags };
}
