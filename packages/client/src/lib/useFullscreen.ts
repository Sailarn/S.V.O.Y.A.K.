import { useEffect, useState } from 'react';

/** iPhone Safari has no element fullscreen at all, so the control hides rather than
 *  sitting there doing nothing. */
export function useFullscreen(): { supported: boolean; active: boolean; toggle: () => void } {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const onChange = () => setActive(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen().catch(() => undefined);
  };

  return {
    supported: typeof document !== 'undefined' && document.fullscreenEnabled,
    active,
    toggle,
  };
}
