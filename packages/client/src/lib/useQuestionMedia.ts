import { useCallback, useEffect, useRef } from 'react';
import type { MediaPreference } from '@/state/mediaSound';

function applySound(element: HTMLMediaElement, sound: MediaPreference): void {
  element.volume = sound.volume / 100;
  element.muted = sound.muted;
}

function soundOf(element: HTMLMediaElement): MediaPreference {
  return { volume: Math.round(element.volume * 100), muted: element.muted };
}

function sameSound(left: MediaPreference, right: MediaPreference): boolean {
  return left.volume === right.volume && left.muted === right.muted;
}

/** Runs a question's `<audio>` or `<video>`: it plays at this device's media sound, stops
 *  while the host has the game paused (picking up on resume only if it was playing), and
 *  whatever the person does with the player's own volume or mute becomes their choice
 *  (`onChoose`) — there is no other sound control for media (D-65).
 *
 *  A callback ref rather than a ref object, so one hook serves both element types (a
 *  `RefObject` does not widen). The sound is applied the moment the element mounts, before
 *  autoplay starts, so a muted device plays silently instead of blaring for a frame. A
 *  `volumechange` that only echoes what was just applied is not a choice; anything else is. */
export function useQuestionMedia(media: {
  sound: MediaPreference;
  paused: boolean;
  onChoose: (sound: MediaPreference) => void;
}): (element: HTMLMediaElement | null) => void {
  const { sound, paused, onChoose } = media;
  const elementRef = useRef<HTMLMediaElement | null>(null);
  const applied = useRef(sound);
  const chooseRef = useRef(onChoose);
  chooseRef.current = onChoose;
  const stoppedByPause = useRef(false);

  const onVolumeChange = useCallback((event: Event) => {
    const now = soundOf(event.currentTarget as HTMLMediaElement);
    if (sameSound(now, applied.current)) return;
    applied.current = now;
    chooseRef.current(now);
  }, []);

  useEffect(() => {
    applied.current = sound;
    if (elementRef.current) applySound(elementRef.current, sound);
  }, [sound]);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    if (paused && !element.paused) {
      element.pause();
      stoppedByPause.current = true;
    }
    if (!paused && stoppedByPause.current) {
      stoppedByPause.current = false;
      // A browser that refuses to resume on its own leaves the player's own play button.
      element.play().catch(() => undefined);
    }
  }, [paused]);

  return useCallback(
    (element: HTMLMediaElement | null) => {
      elementRef.current?.removeEventListener('volumechange', onVolumeChange);
      elementRef.current = element;
      if (!element) return;
      applySound(element, applied.current);
      element.addEventListener('volumechange', onVolumeChange);
    },
    [onVolumeChange],
  );
}
