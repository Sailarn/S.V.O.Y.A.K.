import { useEffect, useState } from 'react';

/** How long a question's media may take before its device offers to open it on its own. */
export const SLOW_MEDIA_MS = 10_000;

/** Whether a piece of media is still not ready this long after it was first asked for — a
 *  new address starts the wait over. */
export function useSlowToLoad(url: string, ready: boolean, after = SLOW_MEDIA_MS): boolean {
  const [slow, setSlow] = useState(false);

  // A new address is new media: its wait starts over, though the effect never reads it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above.
  useEffect(() => {
    setSlow(false);
    const timer = setTimeout(() => setSlow(true), after);
    return () => clearTimeout(timer);
  }, [url, after]);

  return slow && !ready;
}

/** Reports once a media element can play — at once, if it already can. */
export function onceReady(element: HTMLMediaElement | null, onReady: () => void): () => void {
  if (!element) return () => undefined;
  if (element.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
    onReady();
    return () => undefined;
  }
  element.addEventListener('canplay', onReady, { once: true });
  return () => element.removeEventListener('canplay', onReady);
}
