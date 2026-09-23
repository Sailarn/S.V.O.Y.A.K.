import { useCallback, useEffect, useRef } from 'react';

function applyVolume(element: HTMLMediaElement, level: number): void {
  element.volume = level / 100;
  element.muted = level === 0;
}

/** Keeps a question's `<audio>` or `<video>` at the given 0–100 level, and stopped while
 *  the host has the game paused — picking up again on resume only if it was playing when
 *  the pause came. A callback ref rather than a ref object, so one hook serves both element
 *  types (a `RefObject` does not widen). The level is applied the moment the element
 *  mounts — before autoplay starts, so a muted device plays silently instead of blaring for
 *  a frame. */
export function useQuestionMedia(media: {
  level: number;
  paused: boolean;
}): (element: HTMLMediaElement | null) => void {
  const { level, paused } = media;
  const elementRef = useRef<HTMLMediaElement | null>(null);
  const levelRef = useRef(level);
  levelRef.current = level;
  const stoppedByPause = useRef(false);

  useEffect(() => {
    if (elementRef.current) applyVolume(elementRef.current, level);
  }, [level]);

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

  return useCallback((element: HTMLMediaElement | null) => {
    elementRef.current = element;
    if (element) applyVolume(element, levelRef.current);
  }, []);
}
