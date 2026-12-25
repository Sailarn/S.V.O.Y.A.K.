import { useCallback, useEffect, useRef, useState } from 'react';

/** How long a held button is held (D-241): one number, to tune at the table. */
export const HOLD_MS = 1000;

export type HoldState = 'idle' | 'holding' | 'letGo';

/** How long the button says what it wants after being let go too soon. */
const HINT_MS = 1500;

/** A press that counts only once held for `HOLD_MS`: `press` starts it and hands back what
 *  ends it early. Off the screen, or not `enabled` any more, it never lands. */
export function useHold(onHeld: () => void, enabled: boolean) {
  const [state, setState] = useState<HoldState>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const holding = useRef(false);
  const latest = useRef(onHeld);
  latest.current = onHeld;

  const settle = useCallback((next: HoldState) => {
    clearTimeout(timer.current);
    holding.current = false;
    setState(next);
  }, []);

  const letGo = useCallback(() => {
    if (!holding.current) return;
    settle('letGo');
    timer.current = setTimeout(() => setState('idle'), HINT_MS);
  }, [settle]);

  const press = useCallback(() => {
    if (!enabled || holding.current) return letGo;
    clearTimeout(timer.current);
    holding.current = true;
    setState('holding');
    timer.current = setTimeout(() => {
      settle('idle');
      latest.current();
    }, HOLD_MS);
    return letGo;
  }, [enabled, letGo, settle]);

  useEffect(() => {
    if (!enabled) settle('idle');
  }, [enabled, settle]);
  useEffect(() => () => clearTimeout(timer.current), []);

  return { state, press, letGo };
}
