import { SOUND_MOMENTS, type SoundId, type SoundMap } from '@svoyak/protocol';
import { type HostedRoom, putSoundMap, uploadSound } from '@/net/sounds';
import type { DeviceSound, SoundSetConfig } from '@/state/soundSetConfig';

/** Each of this device's sounds already sent to a room this page, by room and its own id:
 *  sent once, however many changes use it. A failed send is forgotten, so the next one
 *  tries again. */
const sent = new Map<string, Promise<SoundId | null>>();

function roomIdOf(room: HostedRoom, sound: DeviceSound): Promise<SoundId | null> {
  const key = `${room.roomId}:${sound.id}`;
  let id = sent.get(key);
  if (!id) {
    id = uploadSound(room, sound.file).then((played) => {
      if (played === null) sent.delete(key);
      return played;
    });
    sent.set(key, id);
  }
  return id;
}

/** Gives the room the device's set (D-103): every sound a moment plays sent to the server
 *  for that room, and the room told what it plays now. A sound that could not be sent
 *  leaves its moment silent rather than holding the game up. */
export async function sendSoundSet(
  room: HostedRoom,
  set: { sounds: DeviceSound[]; config: SoundSetConfig },
): Promise<void> {
  const entries = await Promise.all(
    SOUND_MOMENTS.map(async (moment) => {
      const sound = set.sounds.find((own) => own.id === set.config.moments[moment]);
      return [moment, sound ? await roomIdOf(room, sound) : null] as const;
    }),
  );
  await putSoundMap(room, Object.fromEntries(entries) as SoundMap);
}
