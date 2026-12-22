import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useCopy } from '@/lib/useCopy';
import { useEscapeKey } from '@/lib/useEscapeKey';

/** How long a finger rests on the words before «Copy» comes up: the phone's own long press. */
const HOLD_MS = 500;
/** A finger that moves this far is scrolling, not holding. */
const SLOP_PX = 10;

/** How long «Copied» stays up. */
const SAID_MS = 800;

/** How far the bubble keeps from the screen's edges: half its width, and its height. */
const EDGE_PX = 56;

type Spot = { x: number; y: number };

/** Where the bubble sits: just above the press, never past the screen's edges. */
function insideScreen(spot: Spot): { left: number; top: number } {
  return {
    left: Math.min(Math.max(spot.x, EDGE_PX), window.innerWidth - EDGE_PX),
    top: Math.max(spot.y - 8, EDGE_PX),
  };
}

/** Words on the game screen, where nothing can be selected by accident (`sv-no-select`), that
 *  can still be copied on purpose: a right-click, or a long press on a touch screen, brings up
 *  «Copy» where it happened, which puts `text` on the clipboard and says so. A browser that
 *  refuses the clipboard says that instead. A tap anywhere else, or Escape, puts it away. */
export function CopyableText({ text, children }: { text: string; children: ReactNode }) {
  const { t } = useTranslation();
  const { copied, failed, copy } = useCopy();
  const [spot, setSpot] = useState<Spot | null>(null);
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; from: Spot } | null>(null);
  const close = useCallback(() => setSpot(null), []);
  useEscapeKey(close);

  const letGo = useCallback(() => {
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
  }, []);
  useEffect(() => letGo, [letGo]);
  // Copied: the word says so a moment, then the bubble goes.
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(close, SAID_MS);
    return () => clearTimeout(timer);
  }, [copied, close]);

  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a right-click or a long press on
          words, which a keyboard copies its own way. */}
      <span
        className="contents"
        onContextMenu={(event) => {
          event.preventDefault();
          setSpot({ x: event.clientX, y: event.clientY });
        }}
        onPointerDown={(event) => {
          if (event.pointerType !== 'touch') return;
          const from = { x: event.clientX, y: event.clientY };
          letGo();
          hold.current = { from, timer: setTimeout(() => setSpot(from), HOLD_MS) };
        }}
        onPointerMove={(event) => {
          const from = hold.current?.from;
          if (!from) return;
          if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > SLOP_PX) letGo();
        }}
        onPointerUp={letGo}
        onPointerCancel={letGo}
      >
        {children}
      </span>
      {spot
        ? createPortal(
            <div className="fixed inset-0 z-50">
              <button
                type="button"
                aria-label={t('inspector.close')}
                className="absolute inset-0 cursor-default"
                onClick={close}
              />
              <button
                type="button"
                className="absolute -translate-x-1/2 -translate-y-full cursor-pointer rounded-sm border border-line bg-surface-2 px-3 py-1.5 font-semibold text-fg text-sm shadow-2"
                style={insideScreen(spot)}
                onClick={() => copy('text', text)}
              >
                {t(copied ? 'board.copied' : failed ? 'board.copyFailed' : 'board.copy')}
              </button>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
