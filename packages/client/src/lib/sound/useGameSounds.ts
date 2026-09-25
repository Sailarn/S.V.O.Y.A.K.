import { MENU_MUSIC, type RoomView } from '@svoyak/protocol';
import { useEffect, useRef } from 'react';
import { type PlayingSound, playSound } from '@/lib/sound/soundBoard';
import {
  gameSoundsPlayHere,
  PRESENTATION_MOMENTS,
  presenting,
  soundMomentsBetween,
} from '@/lib/sound/soundMoments';
import { useRoom } from '@/state/room';
import { useSettings } from '@/state/settings';

/** Plays the game's sounds on this device as their moments happen (D-89): each through the
 *  room's own mapping, at this device's general volume, where the device's switch and the
 *  room's rule say they play. The final's thinking music fades with the writing it
 *  accompanies; a presentation's sound, with the next one or the presentation's end. A room seen for the first time plays nothing — joining is not a moment. */
export function useGameSounds(room: RoomView): void {
  const role = useRoom((state) => state.role ?? 'watcher');
  const volume = useSettings((state) => state.volume);
  const gameSounds = useSettings((state) => state.gameSounds);
  const gameSoundsChosen = useSettings((state) => state.gameSoundsChosen);
  const previous = useRef<RoomView | null>(null);
  const thinking = useRef<PlayingSound | null>(null);
  const presentation = useRef<PlayingSound | null>(null);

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

    const plays = gameSoundsPlayHere(
      { gameSounds, gameSoundsChosen },
      { watchersOnlySound: room.rules.watchersOnlySound, role, watcherPresent: room.watchers > 0 },
    );
    if (!plays || volume === 0) return;
    for (const moment of soundMomentsBetween(before, room)) {
      const sound = room.rules.soundMap[moment];
      if (!sound) continue;
      const playing = playSound(sound, volume / 100);
      if (moment === 'finalThinking') {
        thinking.current?.stop();
        thinking.current = playing;
      }
      if (PRESENTATION_MOMENTS.includes(moment)) {
        presentation.current?.fadeOut();
        presentation.current = playing;
      }
    }
  }, [room, role, volume, gameSounds, gameSoundsChosen]);

  useEffect(
    () => () => {
      thinking.current?.stop();
      presentation.current?.stop();
    },
    [],
  );
}

/** The music in the menus and the lobby (D-89), the sample set's, while this device's music
 *  switch is on — stopping once a game is under way, and following the general volume. */
export function useMenuMusic(active: boolean): void {
  const volume = useSettings((state) => state.volume);
  const music = useSettings((state) => state.music);
  const playing = useRef<PlayingSound | null>(null);
  const plays = active && music && volume > 0;

  useEffect(() => {
    if (!plays) return;
    const sound = playSound(MENU_MUSIC, useSettings.getState().volume / 100, { loop: true });
    playing.current = sound;
    return () => {
      sound.stop();
      playing.current = null;
    };
  }, [plays]);

  useEffect(() => {
    playing.current?.setVolume(volume / 100);
  }, [volume]);
}
