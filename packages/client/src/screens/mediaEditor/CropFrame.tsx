import type { CropRect } from '@svoyak/protocol';
import { type PointerEvent, useRef } from 'react';

/** A video's own width and height. */
export interface FrameSize {
  width: number;
  height: number;
}

const PERCENT = 100;
/** A rectangle drawn smaller than this, in the video's pixels, is a click, not a crop. */
const SMALLEST_SIDE = 8;

function pointIn(event: PointerEvent<HTMLDivElement>, size: FrameSize): { x: number; y: number } {
  const box = event.currentTarget.getBoundingClientRect();
  const clamp = (value: number, most: number) => Math.min(most, Math.max(0, Math.round(value)));
  return {
    x: clamp(((event.clientX - box.left) / box.width) * size.width, size.width),
    y: clamp(((event.clientY - box.top) / box.height) * size.height, size.height),
  };
}

function rectBetween(from: { x: number; y: number }, to: { x: number; y: number }): CropRect {
  return {
    x: Math.min(from.x, to.x),
    y: Math.min(from.y, to.y),
    width: Math.abs(to.x - from.x),
    height: Math.abs(to.y - from.y),
  };
}

/** Over the video: the author draws the rectangle to keep, everything outside it dimmed. */
export function CropFrame({
  size,
  rect,
  onChange,
}: {
  size: FrameSize;
  rect: CropRect | null;
  onChange: (rect: CropRect | null) => void;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const share = (value: number, of: number) => `${(value / of) * PERCENT}%`;

  return (
    <div
      className="absolute inset-0 cursor-crosshair touch-none overflow-hidden"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = pointIn(event, size);
      }}
      onPointerMove={(event) => {
        if (start.current) onChange(rectBetween(start.current, pointIn(event, size)));
      }}
      onPointerUp={(event) => {
        if (!start.current) return;
        const drawn = rectBetween(start.current, pointIn(event, size));
        start.current = null;
        if (drawn.width < SMALLEST_SIDE || drawn.height < SMALLEST_SIDE) onChange(null);
        else onChange(drawn);
      }}
    >
      {rect ? (
        <div
          className="absolute border-2 border-accent shadow-[0_0_0_9999px_#0A0D14A6]"
          style={{
            left: share(rect.x, size.width),
            top: share(rect.y, size.height),
            width: share(rect.width, size.width),
            height: share(rect.height, size.height),
          }}
        />
      ) : null}
    </div>
  );
}
