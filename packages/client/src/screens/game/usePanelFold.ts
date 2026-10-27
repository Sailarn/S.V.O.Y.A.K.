import type { Role } from '@svoyak/protocol';
import { useEffect, useRef, useState } from 'react';

/** Whether the game's side panel is open, and the way to fold or open it by hand. */
export function usePanelFold({
  phone,
  role,
  started,
}: {
  phone: boolean;
  role: Role | null;
  started: boolean;
}) {
  // On a phone the stage comes first: once the game is on, a player's or watcher's panel —
  // seats, controls, chat — starts folded under it. The host's stays open: the judge pad
  // and «Далі» live there. Before the start it is open for the ready button, and folds by
  // itself when the game starts, unless its owner has already opened or closed it.
  const [panelOpen, setPanelOpen] = useState(() => !phone || role === 'host' || !started);
  const panelTouched = useRef(false);
  const togglePanel = (open: boolean) => {
    panelTouched.current = true;
    setPanelOpen(open);
  };
  useEffect(() => {
    if (started && phone && role !== 'host' && !panelTouched.current) setPanelOpen(false);
  }, [started, phone, role]);
  return { panelOpen, togglePanel };
}
