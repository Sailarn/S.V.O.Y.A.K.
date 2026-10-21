import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import {
  type AudioKind,
  audioKindOf,
  MAX_SOUND_BYTES,
  MAX_SOUND_SET_BYTES,
  type SoundId,
} from '@svoyak/protocol';
import { KEEP_FOREVER } from '../httpHeaders.ts';
import { soundsDir } from '../storage/paths.ts';

/** How each kind of audio a host may add (D-90) is sent back to the browsers. */
const AUDIO_KINDS: Readonly<Record<AudioKind, { contentType: string }>> = {
  mp3: { contentType: 'audio/mpeg' },
  m4a: { contentType: 'audio/mp4' },
  wav: { contentType: 'audio/wav' },
};

export class SoundTooLargeError extends Error {}
export class NotAudioError extends Error {}

/** A room's own sounds live in a folder of their own, gone with the room (D-103). */
function roomFolder(roomId: string): string {
  return join(soundsDir(), roomId);
}

function bytesIn(folder: string): number {
  if (!existsSync(folder)) return 0;
  return readdirSync(folder).reduce((total, name) => total + statSync(join(folder, name)).size, 0);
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

/** Stores one of a room's sounds, sent by its host (D-103): refused past the size limit, past
 *  the room's own total, or when it is not audio; kept once, by its content's hash, however
 *  many times it arrives. Hands back the id the room plays it under. */
export async function storeSound(
  roomId: string,
  body: AsyncIterable<Uint8Array>,
): Promise<SoundId> {
  const bytes = await readCapped(body);
  const kind = audioKindOf(bytes);
  if (!kind) throw new NotAudioError('Only MP3, M4A and WAV sounds are accepted.');

  const hash = createHash('sha256').update(bytes).digest('hex');
  const folder = roomFolder(roomId);
  const path = join(folder, `${hash}.${kind}`);
  if (existsSync(path)) return hash;
  if (bytesIn(folder) + bytes.length > MAX_SOUND_SET_BYTES) {
    throw new SoundTooLargeError('This game holds as many sounds as it can.');
  }
  await mkdir(folder, { recursive: true });
  await writeFile(path, bytes);
  return hash;
}

/** Where one of a room's sounds is, and how to label it — null when it has no such sound. */
export function storedSound(
  roomId: string,
  hash: string,
): { path: string; contentType: string } | null {
  for (const [kind, { contentType }] of Object.entries(AUDIO_KINDS)) {
    const path = join(roomFolder(roomId), `${hash}.${kind}`);
    if (existsSync(path)) return { path, contentType };
  }
  return null;
}

/** A room is gone, and its sounds with it. */
export function forgetRoomSounds(roomId: string): void {
  rmSync(roomFolder(roomId), { recursive: true, force: true });
}

/** Clears out what no room holds any more: folders of rooms that are gone, and anything
 *  else loose in the sounds folder (D-103). */
export function sweepSounds(liveRooms: Set<string>): void {
  if (!existsSync(soundsDir())) return;
  for (const entry of readdirSync(soundsDir())) {
    if (!liveRooms.has(entry)) rmSync(join(soundsDir(), entry), { recursive: true, force: true });
  }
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
    'cache-control': KEEP_FOREVER,
  });
  await pipeline(createReadStream(sound.path), res);
}
