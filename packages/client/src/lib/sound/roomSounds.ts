import { SOUND_MOMENTS, type SoundId, type SoundMap } from '@svoyak/protocol';
import { uploadSound } from '@/net/sounds';
import type { DeviceSound, SoundSetConfig } from '@/state/soundSet';

/** Each of this device's sounds already sent this page, by its own id: sent once, however
 *  many rooms or changes use it. A failed send is forgotten, so the next one tries again. */
const sent = new Map<string, Promise<SoundId | null>>();

function roomIdOf(sound: DeviceSound): Promise<SoundId | null> {
  let id = sent.get(sound.id);
  if (!id) {
    id = uploadSound(sound.file).then((room) => {
      if (room === null) sent.delete(sound.id);
      return room;
    });
    sent.set(sound.id, id);
  }
  return id;
}

/** The room's mapping from the device's set (D-103): every sound a moment plays sent to the
 *  server for the room, and the room told the ids it plays them under. A sound that could
 *  not be sent leaves its moment silent rather than holding the game up. */
export async function roomSoundMap(set: {
  sounds: DeviceSound[];
  config: SoundSetConfig;
}): Promise<SoundMap> {
  const entries = await Promise.all(
    SOUND_MOMENTS.map(async (moment) => {
      const sound = set.sounds.find((own) => own.id === set.config.moments[moment]);
      return [moment, sound ? await roomIdOf(sound) : null] as const;
    }),
  );
  return Object.fromEntries(entries) as SoundMap;
}
