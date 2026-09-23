import type { Role } from '@svoyak/protocol';
import { create } from 'zustand';
import { useRoom } from '@/state/room';
import { useSettings } from '@/state/settings';

/** Every game in which this browser's owner has taken the sound into their own hands, by
 *  room id (D-57). From then on, the host's room switch no longer applies to this device. */
export const SOUND_OWNERS_KEY = 'svoyak.soundOwners';

export function readSoundOwners(storage: Pick<Storage, 'getItem'>): Record<string, true> {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(SOUND_OWNERS_KEY) ?? '{}');
    const isMap = typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);
    return isMap ? (parsed as Record<string, true>) : {};
  } catch {
    return {};
  }
}

function persist(owners: Record<string, true>): void {
  try {
    window.localStorage.setItem(SOUND_OWNERS_KEY, JSON.stringify(owners));
  } catch {
    // Without storage the choice still holds until the page reloads.
  }
}

/** How loud this device plays a question's media (D-57): the device's own volume, unless
 *  the room plays sound on watchers' screens only and this device is not a watcher — then
 *  silent, until whoever holds it takes the sound into their own hands. */
export function effectiveVolume(device: {
  volume: number;
  watchersOnlySound: boolean;
  role: Role;
  owned: boolean;
}): number {
  const silenced = device.watchersOnlySound && device.role !== 'watcher' && !device.owned;
  return silenced ? 0 : device.volume;
}

interface SoundOwnersState {
  owners: Record<string, true>;
  takeControl: (roomId: string) => void;
}

const useSoundOwners = create<SoundOwnersState>((set, get) => ({
  owners: typeof window === 'undefined' ? {} : readSoundOwners(window.localStorage),
  takeControl: (roomId) => {
    if (get().owners[roomId]) return;
    const owners: Record<string, true> = { ...get().owners, [roomId]: true };
    persist(owners);
    set({ owners });
  },
}));

/** This device's volume in the room it is in, and the one way to change it: moving it
 *  hands the sound over to this device's owner for the rest of the game. */
export function useRoomVolume(): { level: number; setLevel: (level: number) => void } {
  const volume = useSettings((state) => state.volume);
  const setVolume = useSettings((state) => state.setVolume);
  const roomId = useRoom((state) => state.room?.roomId ?? null);
  const watchersOnlySound = useRoom((state) => state.room?.rules.watchersOnlySound === true);
  const role = useRoom((state) => state.role ?? 'watcher');
  const owned = useSoundOwners((state) => roomId !== null && state.owners[roomId] === true);
  const takeControl = useSoundOwners((state) => state.takeControl);

  return {
    level: effectiveVolume({ volume, watchersOnlySound, role, owned }),
    setLevel: (level) => {
      if (roomId !== null) takeControl(roomId);
      setVolume(level);
    },
  };
}
