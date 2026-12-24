import type { RoomView } from '@svoyak/protocol';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import {
  onSoundChange,
  type PlayingSound,
  playSound,
  preloadSounds,
  soundIsOn,
} from '@/lib/sound/soundBoard';
import {
  gameSoundsPlayHere,
  PRESENTATION_MOMENTS,
  presenting,
  resultMoments,
  soundMomentsBetween,
} from '@/lib/sound/soundMoments';
import { useRoom } from '@/state/room';
import { useSettings } from '@/state/settings';
import { useSoundSet } from '@/state/soundSet';

/** Plays the game's sounds on this device as their moments happen (D-89): each through the
 *  room's own mapping, at this device's general volume, where the device's switch and the
 *  room's rule say they play. The final's thinking music fades with the writing it
 *  accompanies; a presentation's sound, with the next one or the presentation's end; how a
 *  question went, with the next result (D-228). A room seen for the first time plays nothing — joining is not a moment. Says whether
 *  this device should be playing them but its sound is off — never tapped since the page
 *  opened, or put to sleep (D-136). */
export function useGameSounds(room: RoomView): { soundOff: boolean } {
  const role = useRoom((state) => state.role ?? 'watcher');
  const volume = useSettings((state) => state.volume);
  const gameSounds = useSettings((state) => state.gameSounds);
  const gameSoundsChosen = useSettings((state) => state.gameSoundsChosen);
  const previous = useRef<RoomView | null>(null);
  const thinking = useRef<PlayingSound | null>(null);
  const presentation = useRef<PlayingSound | null>(null);
  const result = useRef<PlayingSound | null>(null);
  const plays = gameSoundsPlayHere(
    { gameSounds, gameSoundsChosen },
    { watchersOnlySound: room.rules.watchersOnlySound, role, watcherPresent: room.watchers > 0 },
  );
  const soundOn = useSyncExternalStore(onSoundChange, soundIsOn);
  const roomId = room.roomId;
  // The room's sounds, by id: a new list only when the host changes the set.
  const soundIds = [...new Set(Object.values(room.rules.soundMap).filter((id) => id !== null))]
    .sort()
    .join(',');

  // Every sound this device will play, ready before its moment (D-136).
  useEffect(() => {
    if (!plays || soundIds === '') return;
    preloadSounds(soundIds.split(',').map((id) => ({ kind: 'room', roomId, id })));
  }, [plays, roomId, soundIds]);

  useEffect(() => {
    const before = previous.current;
    previous.current = room;
    const writing = room.game?.open?.answerDeadline != null && room.game.open.reveal === null;
    if (!writing) {
      thinking.current?.fadeOut();
      thinking.current = null;
    }
    if (!presenting(room)) {
      presentation.current?.fadeOut();
      presentation.current = null;
    }
    if (!before) return;
    if (!plays || volume === 0) return;
    for (const moment of soundMomentsBetween(before, room)) {
      const sound = room.rules.soundMap[moment];
      if (!sound) continue;
      const playing = playSound({ kind: 'room', roomId: room.roomId, id: sound }, volume / 100);
      if (moment === 'finalThinking') {
        thinking.current?.stop();
        thinking.current = playing;
      }
      if (PRESENTATION_MOMENTS.includes(moment)) {
        presentation.current?.fadeOut();
        presentation.current = playing;
      }
    }
    const resultSound = resultMoments(before, room)
      .map((moment) => room.rules.soundMap[moment])
      .find((id) => id != null);
    if (resultSound) {
      result.current?.fadeOut();
      result.current = playSound(
        { kind: 'room', roomId: room.roomId, id: resultSound },
        volume / 100,
      );
    }
  }, [room, plays, volume]);

  useEffect(
    () => () => {
      thinking.current?.stop();
      presentation.current?.stop();
      result.current?.stop();
    },
    [],
  );
  return { soundOff: plays && volume > 0 && !soundOn };
}

/** The music in the menus and the lobby (D-89), the one this device's set names (D-103),
 *  while its music switch is on — none until it names one; stopping once a game is under
 *  way, and following the general volume. */
export function useMenuMusic(active: boolean): void {
  const volume = useSettings((state) => state.volume);
  const music = useSettings((state) => state.music);
  const track = useSoundSet((state) =>
    state.sounds.find((sound) => sound.id === state.config.menuMusic),
  );
  const playing = useRef<PlayingSound | null>(null);
  const plays = active && music && volume > 0;

  useEffect(() => {
    if (!plays || !track) return;
    const sound = playSound(
      { kind: 'device', id: track.id, file: track.file },
      useSettings.getState().volume / 100,
      { loop: true },
    );
    playing.current = sound;
    return () => {
      sound.stop();
      playing.current = null;
    };
  }, [plays, track]);

  useEffect(() => {
    playing.current?.setVolume(volume / 100);
  }, [volume]);
}
