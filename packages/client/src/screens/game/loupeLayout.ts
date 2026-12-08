import type { PointSpot } from '@svoyak/protocol';

/** How much bigger the picture is under the loupe. */
export const LOUPE_ZOOM = 3;
/** The loupe's width and height on screen, in CSS pixels. */
export const LOUPE_SIZE = 128;
/** How far above the finger the loupe sits, so the finger never covers it. */
const LOUPE_LIFT = 96;
/** The least gap between the loupe and the screen's edge. */
const LOUPE_MARGIN = 8;

/** The picture's place inside the loupe: its size and offset, so the spot under the finger
 *  is the loupe's centre. */
export function loupeBackground(
  spot: PointSpot,
  box: { width: number; height: number },
): { size: string; position: string } {
  const width = box.width * LOUPE_ZOOM;
  const height = box.height * LOUPE_ZOOM;
  const left = LOUPE_SIZE / 2 - spot.x * width;
  const top = LOUPE_SIZE / 2 - spot.y * height;
  return { size: `${width}px ${height}px`, position: `${left}px ${top}px` };
}

/** Where the loupe's top-left corner goes on screen: above the finger, or below it when
 *  there is no room above, and always inside the screen. */
export function loupePlace(
  finger: { x: number; y: number },
  screen: { width: number; height: number },
): { left: number; top: number } {
  const half = LOUPE_SIZE / 2;
  const above = finger.y - LOUPE_LIFT - half;
  const top = above >= LOUPE_MARGIN ? above : finger.y + LOUPE_LIFT - half;
  const left = Math.min(
    Math.max(finger.x - half, LOUPE_MARGIN),
    screen.width - LOUPE_SIZE - LOUPE_MARGIN,
  );
  return { left, top: Math.min(top, screen.height - LOUPE_SIZE - LOUPE_MARGIN) };
}
