import { SOUNDS_PATH, type SoundId, type SoundUploadResult } from '@svoyak/protocol';

/** Where a room's sound is played from: the copy its host's device sent (D-103). */
export function soundUrl(id: SoundId): string {
  return `${SOUNDS_PATH}/${id}`;
}

/** Sends one of the host's sounds to the server, for a room to play (D-103), and hands back
 *  the id it plays under — null when the server would not take it. */
export async function uploadSound(file: Blob): Promise<SoundId | null> {
  const response = await fetch(SOUNDS_PATH, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream' },
    body: file,
  }).catch(() => null);
  if (response?.status !== 201) return null;
  return ((await response.json()) as SoundUploadResult).id;
}
