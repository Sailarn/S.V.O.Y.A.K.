import { type RefObject, useEffect, useRef } from 'react';

/** How far from its end, in pixels, a list still counts as read to the end. */
const NEAR_END = 24;

/** Keeps a scrolled list at its newest line as lines arrive, unless whoever reads it has
 *  scrolled up (D-229). `view` names what is on show: another view starts at its end. */
export function useFollowNewest(
  list: RefObject<HTMLElement | null>,
  { view, newest }: { view: string; newest: string | undefined },
): { onScroll: () => void; follow: () => void } {
  const following = useRef(true);
  const shown = useRef<string | null>(null);

  // `newest` is why this runs again: a line arrived.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above.
  useEffect(() => {
    if (shown.current !== view) following.current = true;
    shown.current = view;
    const element = list.current;
    if (element && following.current) element.scrollTop = element.scrollHeight;
  }, [list, view, newest]);

  return {
    onScroll: () => {
      const element = list.current;
      if (!element) return;
      const left = element.scrollHeight - element.scrollTop - element.clientHeight;
      following.current = left <= NEAR_END;
    },
    follow: () => {
      following.current = true;
    },
  };
}
