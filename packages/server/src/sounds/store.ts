import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { type CustomSoundId, MAX_SOUND_BYTES } from '@svoyak/protocol';
import { soundsDir } from '../storage/paths.ts';

/** The audio a host may add as a sound of their own (D-90), told apart by the file's first
 *  bytes, never its name: MP3, M4A (MPEG-4 audio) and WAV — what every browser, iPhones
 *  included, plays. */
const AUDIO_KINDS = {
  mp3: { contentType: 'audio/mpeg' },
  m4a: { contentType: 'audio/mp4' },
  wav: { contentType: 'audio/wav' },
} as const;
type AudioKind = keyof typeof AUDIO_KINDS;

export class SoundTooLargeError extends Error {}
export class NotAudioError extends Error {}

/** Which audio the bytes are, or null for anything else. */
export function audioKindOf(bytes: Buffer): AudioKind | null {
  const ascii = (start: number, end: number) => bytes.subarray(start, end).toString('latin1');
  if (ascii(0, 3) === 'ID3') return 'mp3';
  // An MP3 with no tag starts on a frame: eleven set bits.
  if (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0) return 'mp3';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE') return 'wav';
  if (ascii(4, 8) === 'ftyp') return 'm4a';
  return null;
}

async function readCapped(body: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of body) {
    size += chunk.byteLength;
    if (size > MAX_SOUND_BYTES) {
      throw new SoundTooLargeError(`A sound can be at most ${MAX_SOUND_BYTES} bytes.`);
    }
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

/** Stores a host's own sound (D-90): refused past the size limit or when it is not audio;
 *  kept once, by its content's hash, however many times it arrives. Hands back its id. */
export async function storeSound(body: AsyncIterable<Uint8Array>): Promise<CustomSoundId> {
  const bytes = await readCapped(body);
  const kind = audioKindOf(bytes);
  if (!kind) throw new NotAudioError('Only MP3, M4A and WAV sounds are accepted.');

  const hash = createHash('sha256').update(bytes).digest('hex');
  await mkdir(soundsDir(), { recursive: true });
  const path = join(soundsDir(), `${hash}.${kind}`);
  if (!existsSync(path)) await writeFile(path, bytes);
  return `mine:${hash}`;
}

/** Where a stored sound is, and how to label it — null when the server does not have it. */
export function storedSound(hash: string): { path: string; contentType: string } | null {
  for (const [kind, { contentType }] of Object.entries(AUDIO_KINDS)) {
    const path = join(soundsDir(), `${hash}.${kind}`);
    if (existsSync(path)) return { path, contentType };
  }
  return null;
}

/** Sends a stored sound as audio and nothing else: its own type, and the browser told not
 *  to guess another. */
export async function sendSound(
  sound: { path: string; contentType: string },
  res: ServerResponse,
): Promise<void> {
  const { size } = await stat(sound.path);
  res.writeHead(200, {
    'content-type': sound.contentType,
    'content-length': size,
    'x-content-type-options': 'nosniff',
    'cache-control': 'public, max-age=31536000, immutable',
  });
  await pipeline(createReadStream(sound.path), res);
}
