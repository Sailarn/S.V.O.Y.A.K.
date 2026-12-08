import type { PointSpot } from '@svoyak/protocol';

/** How much bigger the picture is under the loupe, at most. */
export const LOUPE_ZOOM = 3;
/** The least it magnifies, even on a page zoomed past the picture's own sharpness. */
const LEAST_LOUPE_ZOOM = 1.25;
/** The loupe's width and height as the eye sees it, in screen pixels. */
export const LOUPE_SIZE = 128;
/** How far above the finger the loupe sits, so the finger never covers it. */
const LOUPE_LIFT = 96;
/** The least gap between the loupe and the screen's edge. */
const LOUPE_MARGIN = 8;

/** The part of the page on screen, in the page's own pixels, and how far it is zoomed in —
 *  a pinch-zoomed page shows only part of itself, bigger. */
export interface VisibleArea {
  left: number;
  top: number;
  width: number;
  height: number;
  scale: number;
}

/** The loupe's side in the page's pixels: smaller on a zoomed page, so it looks the same. */
export function loupeSide(area: VisibleArea): number {
  return LOUPE_SIZE / area.scale;
}

/** How much the loupe magnifies the picture's box: up to 3×, but on a pinch-zoomed page
 *  never past one of the picture's own pixels to a screen pixel — beyond that it only blurs. */
export function loupeZoom(naturalWidth: number, boxWidth: number, scale: number): number {
  if (!naturalWidth || !boxWidth) return LOUPE_ZOOM;
  const sharp = naturalWidth / (boxWidth * scale);
  return Math.min(LOUPE_ZOOM, Math.max(LEAST_LOUPE_ZOOM, sharp));
}

/** The picture's place inside the loupe: its size and offset, so the spot under the finger
 *  is the loupe's centre. */
export function loupeBackground(
  spot: PointSpot,
  box: { width: number; height: number },
  look: { side: number; zoom: number },
): { size: string; position: string } {
  const { side, zoom } = look;
  const width = box.width * zoom;
  const height = box.height * zoom;
  const left = side / 2 - spot.x * width;
  const top = side / 2 - spot.y * height;
  return { size: `${width}px ${height}px`, position: `${left}px ${top}px` };
}

/** Where the loupe's top-left corner goes: above the finger, or below it when there is no
 *  room above, and always inside the part of the page that is on screen. */
export function loupePlace(
  finger: { x: number; y: number },
  area: VisibleArea,
): { left: number; top: number } {
  const side = loupeSide(area);
  const lift = LOUPE_LIFT / area.scale;
  const margin = LOUPE_MARGIN / area.scale;
  const half = side / 2;
  const above = finger.y - lift - half;
  const wanted = above >= area.top + margin ? above : finger.y + lift - half;
  const within = (value: number, start: number, length: number) =>
    Math.min(Math.max(value, start + margin), start + length - side - margin);
  return {
    left: within(finger.x - half, area.left, area.width),
    top: within(wanted, area.top, area.height),
  };
}
