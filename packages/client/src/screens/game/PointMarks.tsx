import type { PointSpot } from '@svoyak/protocol';
import type { CSSProperties } from 'react';
import { type PointMarker, PointPin } from '@/screens/game/PointPin';

/** The right spot and how close counts. */
export type PointRing = PointSpot & { tolerance: number; ratio: number | null };

/** The ring's size as the taps are judged: the pack's own ratio measures by the picture's
 *  height, and without one the ring is a circle measured by its width. */
function ringSize({ tolerance, ratio }: PointRing): CSSProperties {
  const diameter = 2 * tolerance * 100;
  if (ratio === null) return { width: `${diameter}%`, aspectRatio: 1 };
  return { width: `${diameter / ratio}%`, height: `${diameter}%` };
}

/** What is drawn over a picture-point question's picture, in a box of the picture's own size:
 *  the right spot ringed at its tolerance, cut off at the picture's edge, and the pins. */
export function PointMarks({ markers, ring }: { markers: PointMarker[]; ring?: PointRing }) {
  return (
    <>
      {ring ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-md"
        >
          <span
            className="-translate-x-1/2 -translate-y-1/2 absolute rounded-full border-2 border-green-400"
            style={{ left: `${ring.x * 100}%`, top: `${ring.y * 100}%`, ...ringSize(ring) }}
          />
        </span>
      ) : null}
      {markers.map((marker) => (
        <PointPin
          key={`${marker.tone}:${marker.x}:${marker.y}:${marker.player?.name ?? ''}`}
          marker={marker}
        />
      ))}
    </>
  );
}
