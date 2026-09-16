import { useEffect } from 'react';

const TAG_ID = 'sv-robots';

/** Only the front door belongs in search results. A private game's link must never be
 *  indexed, so every other screen writes `noindex` while it is on screen. */
export function useIndexable(indexable: boolean): void {
  useEffect(() => {
    if (indexable) return;
    const meta = document.createElement('meta');
    meta.id = TAG_ID;
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.append(meta);
    return () => meta.remove();
  }, [indexable]);
}
