import { z } from 'zod';

/** The moments of a game that may play a sound (D-89).
 *  Adding one is adding its name here, its default below, and where it happens. */
export const SOUND_MOMENTS = [
  'roundBegins',
  'roundThemes',
  'cat',
  'auction',
  'noRisk',
  'forAll',
  'stakeAll',
  'right',
  'rightBig',
  'wrong',
  'nobody',
  'themeStruck',
  'finalThinking',
  'winner',
] as const;
export type SoundMoment = (typeof SOUND_MOMENTS)[number];

/** A sound as a room plays it (D-103): the content hash of the copy the host's device
 *  sent the server for that room. Every device fetches it from there. */
export type SoundId = string;
const SOUND_ID = /^[0-9a-f]{64}$/;

/** A room's own sounds (D-103): uploaded by its host (POST), played by every device (GET,
 *  by hash), gone with the room. */
export function roomSoundsPath(roomId: string): string {
  return `/api/rooms/${roomId}/sounds`;
}

/** What a room plays, set by its host (PUT, a `SoundMap`). */
export function roomSoundMapPath(roomId: string): string {
  return `/api/rooms/${roomId}/sound-map`;
}

/** The header the browser that opened a room proves it with (D-41). */
export const HOST_KEY_HEADER = 'x-host-key';
/** The biggest sound one may add. */
export const MAX_SOUND_BYTES = 2 * 1024 * 1024;
/** How many sounds a device's set holds at most (D-103). */
export const MAX_OWN_SOUNDS = 50;
/** How much a device's set may hold in all (D-103) — and a room's own sounds on the server. */
export const MAX_SOUND_SET_BYTES = 50 * 1024 * 1024;

/** The server's answer to an upload: the sound's id, for the room's mapping. */
export interface SoundUploadResult {
  id: SoundId;
}

/** No sounds ship with the game (D-103): every moment is silent until a host maps one. */
export const DEFAULT_SOUND_MAP: Readonly<Record<SoundMoment, SoundId | null>> = Object.fromEntries(
  SOUND_MOMENTS.map((moment) => [moment, null]),
) as Record<SoundMoment, null>;

/** A right answer worth at least this much gets the big applause. */
export const BIG_APPLAUSE_POINTS = 2_000;

const SoundIdSchema = z.custom<SoundId>(
  (value) => typeof value === 'string' && SOUND_ID.test(value),
);

/** The room's mapping, moment by moment: one of the host's sounds, as the room plays it,
 *  or none. */
export const SoundMap = z.object(
  Object.fromEntries(SOUND_MOMENTS.map((moment) => [moment, SoundIdSchema.nullable()])) as Record<
    SoundMoment,
    z.ZodNullable<typeof SoundIdSchema>
  >,
);
export type SoundMap = z.infer<typeof SoundMap>;

/** The audio a game sound may be (D-90), told apart by the file's first bytes, never its
 *  name: MP3, M4A (MPEG-4 audio) and WAV — what every browser, iPhones included, plays. */
export type AudioKind = 'mp3' | 'm4a' | 'wav';

/** Which audio the bytes are, or null for anything else. */
export function audioKindOf(bytes: Uint8Array): AudioKind | null {
  const ascii = (start: number, end: number) =>
    String.fromCharCode(...bytes.subarray(start, Math.min(end, bytes.length)));
  if (ascii(0, 3) === 'ID3') return 'mp3';
  // An MP3 with no tag starts on a frame: eleven set bits.
  if (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0) return 'mp3';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE') return 'wav';
  if (ascii(4, 8) === 'ftyp') return 'm4a';
  return null;
}

/** The file a sound set travels in (D-103): a zip with this config at its root and the
 *  sounds themselves under `sounds/`, named as people read them. The app writes it; nobody
 *  is expected to. */
export const SOUND_SET_CONFIG = 'sound-set.json';
export const SOUND_SET_FORMAT = 1;

export const SoundSetFile = z.object({
  format: z.literal(SOUND_SET_FORMAT),
  /** Every sound in the set: its file in the zip, and the name it goes by. */
  sounds: z.array(z.object({ file: z.string(), name: z.string() })).max(MAX_OWN_SOUNDS),
  /** What each moment plays, by file — a moment this app doesn't know is ignored. */
  moments: z.record(z.string(), z.string().nullable()),
  menuMusic: z.string().nullable(),
});
export type SoundSetFile = z.infer<typeof SoundSetFile>;
