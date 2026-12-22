import type { Role } from '@svoyak/protocol';
import { create } from 'zustand';
import { deviceStorage } from '@/lib/deviceStorage';
import { useRoom } from '@/state/room';

/** How this browser likes a question's media to sound: the level and mute its owner last
 *  chose on a player's own controls (D-65). Media only — the overall volume in settings is
 *  a separate thing, for the game's own sounds. */
export interface MediaPreference {
  /** 0–100. */
  volume: number;
  muted: boolean;
}

export const MEDIA_SOUND_KEY = 'svoyak.mediaSound';
const DEFAULT_PREFERENCE: MediaPreference = { volume: 100, muted: false };

export function readMediaPreference(storage: Pick<Storage, 'getItem'>): MediaPreference {
  try {
    const parsed = JSON.parse(storage.getItem(MEDIA_SOUND_KEY) ?? 'null') as Partial<
      Record<keyof MediaPreference, unknown>
    > | null;
    const volume = parsed?.volume;
    if (typeof volume !== 'number' || !Number.isFinite(volume)) return DEFAULT_PREFERENCE;
    return {
      volume: Math.min(100, Math.max(0, Math.round(volume))),
      muted: parsed?.muted === true,
    };
  } catch {
    return DEFAULT_PREFERENCE;
  }
}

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

function store(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Without storage the choice still holds until the page reloads.
  }
}

/** How a question's media plays on this device (D-57, D-65, D-88): the browser's own
 *  preference, unless the room keeps sound on watchers' screens only and this device is not
 *  a watcher — then muted, until whoever holds it touches its volume in this game. With no
 *  watcher in the room the host's screen plays instead, so the room still hears it. */
export function mediaSoundFor(device: {
  preference: MediaPreference;
  watchersOnlySound: boolean;
  role: Role;
  owned: boolean;
  watcherPresent: boolean;
}): MediaPreference {
  const soundsHere =
    device.role === 'watcher' || (device.role === 'host' && !device.watcherPresent);
  const silenced = device.watchersOnlySound && !soundsHere && !device.owned;
  return silenced ? { ...device.preference, muted: true } : device.preference;
}

interface MediaSoundChoice {
  preference: MediaPreference;
  owners: Record<string, true>;
}

/** What a choice on a player's own controls leaves behind: the browser's preference, and, in
 *  a game, that game following it from now on. Outside any game (the pack editor's preview)
 *  it is still the preference, so the next clip plays as the last one was left. */
export function choiceMade(
  before: MediaSoundChoice,
  roomId: string | null,
  preference: MediaPreference,
): MediaSoundChoice {
  if (roomId === null || before.owners[roomId]) return { preference, owners: before.owners };
  const owners: Record<string, true> = { ...before.owners, [roomId]: true };
  return { preference, owners };
}

interface MediaSoundState extends MediaSoundChoice {
  /** Somebody used a player's own controls: remember the choice, and from now on this game
   *  follows it rather than the host's switch. */
  choose: (roomId: string | null, preference: MediaPreference) => void;
}

const useMediaSoundStore = create<MediaSoundState>((set, get) => ({
  preference: readMediaPreference(deviceStorage()),
  owners: readSoundOwners(deviceStorage()),
  choose: (roomId, preference) => {
    const before = get();
    const after = choiceMade(before, roomId, preference);
    store(MEDIA_SOUND_KEY, after.preference);
    if (after.owners !== before.owners) store(SOUND_OWNERS_KEY, after.owners);
    set(after);
  },
}));

/** How this device plays media in the room it is in right now, and the way to record a
 *  choice made on a player's own controls. */
export function useMediaSound(): {
  sound: MediaPreference;
  choose: (preference: MediaPreference) => void;
} {
  const roomId = useRoom((state) => state.room?.roomId ?? null);
  const watchersOnlySound = useRoom((state) => state.room?.rules.watchersOnlySound === true);
  const role = useRoom((state) => state.role ?? 'watcher');
  const watcherPresent = useRoom((state) => (state.room?.watchers ?? 0) > 0);
  const preference = useMediaSoundStore((state) => state.preference);
  const owned = useMediaSoundStore((state) => roomId !== null && state.owners[roomId] === true);
  const chooseFor = useMediaSoundStore((state) => state.choose);

  return {
    sound: mediaSoundFor({ preference, watchersOnlySound, role, owned, watcherPresent }),
    choose: (chosen) => chooseFor(roomId, chosen),
  };
}
