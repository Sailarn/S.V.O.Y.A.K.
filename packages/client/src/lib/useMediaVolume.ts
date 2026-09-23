import { useCallback, useEffect, useRef } from 'react';

function apply(element: HTMLMediaElement, level: number): void {
  element.volume = level / 100;
  element.muted = level === 0;
}

/** Keeps an `<audio>` or `<video>` at the given 0–100 level. A callback ref rather than a
 *  ref object, so one hook serves both element types (a `RefObject` does not widen). The
 *  level is applied the moment the element mounts — before autoplay starts, so a muted
 *  device plays silently instead of blaring for a frame. */
export function useMediaVolume(level: number): (element: HTMLMediaElement | null) => void {
  const elementRef = useRef<HTMLMediaElement | null>(null);
  const levelRef = useRef(level);
  levelRef.current = level;

  useEffect(() => {
    if (elementRef.current) apply(elementRef.current, level);
  }, [level]);

  return useCallback((element: HTMLMediaElement | null) => {
    elementRef.current = element;
    if (element) apply(element, levelRef.current);
  }, []);
}
