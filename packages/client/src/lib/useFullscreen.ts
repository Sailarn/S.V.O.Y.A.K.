import { useEffect, useState } from 'react';

/** Shown wherever the browser can actually do it — which includes phones. iPhone Safari
 *  still has no element fullscreen, and there the control hides rather than sitting there
 *  doing nothing. */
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
    // `fullscreenEnabled` answers "is it allowed here", which is false in places the
    // button should still appear; what matters is whether the browser has the call.
    supported:
      typeof document !== 'undefined' &&
      typeof document.documentElement.requestFullscreen === 'function',
    active,
    toggle,
  };
}
