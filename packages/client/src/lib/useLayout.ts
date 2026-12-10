import { useSyncExternalStore } from 'react';

export type Layout = 'desktop' | 'phone';

/** The phone layout is a different arrangement, not a squeezed desktop one. The switch
 *  is width-based and lives in exactly one place. */
const PHONE = '(max-width: 719px)';

function query(): MediaQueryList | null {
  return typeof window === 'undefined' ? null : window.matchMedia(PHONE);
}

function subscribe(onChange: () => void): () => void {
  const media = query();
  media?.addEventListener('change', onChange);
  return () => media?.removeEventListener('change', onChange);
}

export function useLayout(): Layout {
  return useSyncExternalStore(
    subscribe,
    () => (query()?.matches ? 'phone' : 'desktop'),
    () => 'desktop',
  );
}
