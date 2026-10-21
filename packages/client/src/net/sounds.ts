import {
  HOST_KEY_HEADER,
  roomSoundMapPath,
  roomSoundsPath,
  type SoundId,
  type SoundMap,
  type SoundUploadResult,
} from '@svoyak/protocol';
import { BINARY_BODY, JSON_BODY } from '@/net/http';

/** A room, as its host's browser proves it opened it (D-41). */
export interface HostedRoom {
  roomId: string;
  hostKey: string;
}

/** Where one of a room's sounds is played from: the copy its host's device sent (D-103). */
export function soundUrl(roomId: string, id: SoundId): string {
  return `${roomSoundsPath(roomId)}/${id}`;
}

/** Sends one of the host's sounds to the server, for the room to play (D-103), and hands
 *  back the id it plays under — null when the server would not take it. */
export async function uploadSound(room: HostedRoom, file: Blob): Promise<SoundId | null> {
  const response = await fetch(roomSoundsPath(room.roomId), {
    method: 'POST',
    headers: { ...BINARY_BODY, [HOST_KEY_HEADER]: room.hostKey },
    body: file,
  }).catch(() => null);
  if (response?.status !== 201) return null;
  return ((await response.json()) as SoundUploadResult).id;
}

/** Tells the room what it plays now (D-103); every device in it hears of it. */
export async function putSoundMap(room: HostedRoom, soundMap: SoundMap): Promise<void> {
  await fetch(roomSoundMapPath(room.roomId), {
    method: 'PUT',
    headers: { ...JSON_BODY, [HOST_KEY_HEADER]: room.hostKey },
    body: JSON.stringify(soundMap),
  }).catch(() => undefined);
}
