import type { TappedSpot } from '@svoyak/protocol';
import { type PointerEvent, useEffect, useRef, useState } from 'react';

/** How long a finger stays down before the loupe comes up: a quick tap never shows it. */
const HOLD_MS = 180;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** A finger on the picture, while it is down. */
export interface Aim {
  spot: TappedSpot;
  finger: { x: number; y: number };
  box: { width: number; height: number };
  /** Held long enough for the loupe. */
  held: boolean;
}

function aimAt(event: PointerEvent<HTMLElement>): Omit<Aim, 'held'> {
  const rect = event.currentTarget.getBoundingClientRect();
  return {
    spot: {
      x: clamp((event.clientX - rect.left) / rect.width),
      y: clamp((event.clientY - rect.top) / rect.height),
      ratio: rect.width / rect.height,
    },
    finger: { x: event.clientX, y: event.clientY },
    box: { width: rect.width, height: rect.height },
  };
}

/** Picking a spot by finger (D-106): a tap places it at once; held, the loupe comes up and
 *  the spot follows the finger until it lifts — where it lifts is the spot. */
export function useHoldPick(onPick: (spot: TappedSpot) => void) {
  const [aim, setAim] = useState<Aim | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const stop = () => {
    clearTimeout(timer.current);
    setAim(null);
  };

  return {
    aim,
    handlers: {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (!event.isPrimary) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        setAim({ ...aimAt(event), held: false });
        timer.current = setTimeout(
          () => setAim((current) => current && { ...current, held: true }),
          HOLD_MS,
        );
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        if (!event.isPrimary) return;
        // Read now: the event's target is gone by the time React runs the update.
        const moved = aimAt(event);
        setAim((current) => current && { ...moved, held: current.held });
      },
      onPointerUp: (event: PointerEvent<HTMLElement>) => {
        if (!event.isPrimary || !aim) return;
        onPick(aimAt(event).spot);
        stop();
      },
      onPointerCancel: stop,
    },
  };
}
