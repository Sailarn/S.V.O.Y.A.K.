import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { type AudioKind, audioKindOf, MAX_SOUND_BYTES, type SoundId } from '@svoyak/protocol';
import { soundsDir } from '../storage/paths.ts';

/** How each kind of audio a host may add (D-90) is sent back to the browsers. */
const AUDIO_KINDS: Readonly<Record<AudioKind, { contentType: string }>> = {
  mp3: { contentType: 'audio/mpeg' },
  m4a: { contentType: 'audio/mp4' },
  wav: { contentType: 'audio/wav' },
};

export class SoundTooLargeError extends Error {}
export class NotAudioError extends Error {}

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
export async function storeSound(body: AsyncIterable<Uint8Array>): Promise<SoundId> {
  const bytes = await readCapped(body);
  const kind = audioKindOf(bytes);
  if (!kind) throw new NotAudioError('Only MP3, M4A and WAV sounds are accepted.');

  const hash = createHash('sha256').update(bytes).digest('hex');
  await mkdir(soundsDir(), { recursive: true });
  const path = join(soundsDir(), `${hash}.${kind}`);
  if (!existsSync(path)) await writeFile(path, bytes);
  return hash;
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
