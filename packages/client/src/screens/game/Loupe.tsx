import { LOUPE_SIZE, loupeBackground, loupePlace } from '@/screens/game/loupeLayout';
import type { Aim } from '@/screens/game/useHoldPick';

/** The picture, magnified, around the spot under a held finger (D-106): above the finger so
 *  it never covers what is being aimed at, a cross at the exact spot. */
export function Loupe({ url, aim }: { url: string; aim: Aim }) {
  const layer = loupeBackground(aim.spot, aim.box);
  const place = loupePlace(aim.finger, { width: window.innerWidth, height: window.innerHeight });
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed z-60 overflow-hidden rounded-full border-2 border-accent bg-surface-1 bg-no-repeat shadow-3"
      style={{
        left: place.left,
        top: place.top,
        width: LOUPE_SIZE,
        height: LOUPE_SIZE,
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
