import { useEffect } from 'react';

/** While anything is unsaved, closing or reloading the browser tab asks first. Leaving the
 *  editor screen inside the app loses nothing: the packs stay open in memory. */
export function useLeaveGuard(unsaved: boolean): void {
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);
}
