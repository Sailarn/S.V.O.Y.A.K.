import { type RefObject, useEffect, useRef } from 'react';

/** For a popover: while `open`, a press anywhere outside the returned element closes it. */
export function useCloseOnOutsidePress<T extends HTMLElement>(
  open: boolean,
  close: () => void,
): RefObject<T | null> {
  const containerRef = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    const onPress = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener('pointerdown', onPress);
    return () => document.removeEventListener('pointerdown', onPress);
  }, [open, close]);
  return containerRef;
}
