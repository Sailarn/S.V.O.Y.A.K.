import { type RefObject, useEffect, useRef, useState } from 'react';
import {
  hasHung,
  isStarving,
  lateTicks,
  markRunning,
  PING_MS,
  tabStorage,
  wasRunning,
} from '@/lib/modules/frameWatch';
import { postTo } from '@/screens/modules/moduleStageParts';

/** Why a module is switched off on this screen: it stopped answering, or it kept the page's
 *  own clock behind. */
export type FrameOff = 'hung' | 'heavy';

/** Watches a module's frame on this screen (D-154). While it runs, this tab says so, and asks
 *  it every two seconds whether its page still does; one silent too long is switched off —
 *  and so is one that keeps this page's own clock behind, tick after tick. One that was
 *  running when this tab's page last went without a word — too stuck to say goodbye — is held,
 *  for the viewer to start again. */
export function useFrameWatch(
  frame: RefObject<HTMLIFrameElement | null>,
  { mark, loaded }: { mark: string; loaded: boolean },
) {
  const [held, setHeld] = useState(() => wasRunning(tabStorage(), mark));
  const [off, setOff] = useState<FrameOff | null>(null);
  const [starts, setStarts] = useState(0);
  /** When the frame last said anything. */
  const heardAt = useRef(0);
  const running = loaded && !held && off === null;

  useEffect(() => {
    if (!running) return;
    markRunning(tabStorage(), mark);
    heardAt.current = Date.now();
    let due = Date.now() + PING_MS;
    let late = 0;
    const asking = window.setInterval(() => {
      const now = Date.now();
      late = lateTicks(late, { due, now, hidden: document.hidden });
      due = now + PING_MS;
      if (hasHung(heardAt.current, now)) setOff('hung');
      else if (isStarving(late)) setOff('heavy');
      else postTo(frame.current, { t: 'ping' });
    }, PING_MS);
    // A page that goes as it should — a reload, a link, the tab closed — had no hang: only one
    // too stuck to say goodbye leaves the mark behind. One kept for «Back» is marked again
    // when it is shown.
    const leaving = () => markRunning(tabStorage(), null);
    const back = () => markRunning(tabStorage(), mark);
    window.addEventListener('pagehide', leaving);
    window.addEventListener('pageshow', back);
    return () => {
      window.clearInterval(asking);
      window.removeEventListener('pagehide', leaving);
      window.removeEventListener('pageshow', back);
      markRunning(tabStorage(), null);
    };
  }, [running, mark, frame]);

  const startAgain = () => {
    setHeld(false);
    setOff(null);
    setStarts((earlier) => earlier + 1);
  };

  return { held, off, running, starts, startAgain, heardAt };
}
