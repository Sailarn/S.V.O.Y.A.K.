import {
  loupeBackground,
  loupePlace,
  loupeSide,
  loupeZoom,
  type VisibleArea,
} from '@/screens/game/loupeLayout';
import type { Aim } from '@/screens/game/useHoldPick';

/** The part of the page on screen — after a pinch-zoom, only part of it. */
function visibleArea(): VisibleArea {
  const viewport = window.visualViewport;
  if (!viewport) {
    return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight, scale: 1 };
  }
  return {
    left: viewport.offsetLeft,
    top: viewport.offsetTop,
    width: viewport.width,
    height: viewport.height,
    scale: viewport.scale,
  };
}

/** The picture, magnified, around the spot under a held finger (D-106): above the finger so
 *  it never covers what is being aimed at, a cross at the exact spot, and on screen even
 *  when the page is pinch-zoomed — magnifying less there, so it stays sharp. */
export function Loupe({ url, aim, naturalWidth }: { url: string; aim: Aim; naturalWidth: number }) {
  const area = visibleArea();
  const side = loupeSide(area);
  const zoom = loupeZoom(naturalWidth, aim.box.width, area.scale);
  const layer = loupeBackground(aim.spot, aim.box, { side, zoom });
  const place = loupePlace(aim.finger, area);
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed z-60 overflow-hidden rounded-full border-2 border-accent bg-surface-1 bg-no-repeat shadow-3"
      style={{
        left: place.left,
        top: place.top,
        width: side,
        height: side,
        backgroundImage: `url("${url}")`,
        backgroundSize: layer.size,
        backgroundPosition: layer.position,
      }}
    >
      <span className="-translate-x-1/2 absolute top-0 left-1/2 h-full w-px bg-accent" />
      <span className="-translate-y-1/2 absolute top-1/2 left-0 h-px w-full bg-accent" />
    </div>
  );
}
