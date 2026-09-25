import {
  type CustomSoundId,
  isCustomSound,
  SOUNDS_PATH,
  type SoundChoice,
  type SoundUploadResult,
} from '@svoyak/protocol';

const CUSTOM_PREFIX = 'mine:';

/** Where a sound's file is: the game's own under `/sounds`, a host's own on the server
 *  (D-90), which every device in the room fetches from there. */
export function soundUrl(sound: SoundChoice): string {
  return isCustomSound(sound)
    ? `${SOUNDS_PATH}/${sound.slice(CUSTOM_PREFIX.length)}`
    : `/sounds/${sound}.mp3`;
}

/** Why the server would not take a sound. */
export type SoundRefusal = 'tooLarge' | 'notAudio' | 'tooMany' | 'failed';

export class SoundRefused extends Error {
  constructor(readonly reason: SoundRefusal) {
    super(reason);
  }
}

const REFUSALS: Readonly<Record<number, SoundRefusal>> = { 413: 'tooLarge', 415: 'notAudio' };

/** Sends a host's own sound to the server (D-90), which hands back its id. */
export async function uploadSound(file: Blob): Promise<CustomSoundId> {
  const response = await fetch(SOUNDS_PATH, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream' },
    body: file,
  }).catch(() => null);
  if (response?.status !== 201) {
    throw new SoundRefused((response && REFUSALS[response.status]) ?? 'failed');
  }
  return ((await response.json()) as SoundUploadResult).id;
}

/** Whether the server still has the sound — false only when it says so. */
export async function soundOnServer(sound: CustomSoundId): Promise<boolean> {
  const response = await fetch(soundUrl(sound), { method: 'HEAD' }).catch(() => null);
  return response?.status !== 404;
}
