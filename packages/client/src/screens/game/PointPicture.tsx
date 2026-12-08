import type { PointSpot } from '@svoyak/protocol';
import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { Loupe } from '@/screens/game/Loupe';
import { useHoldPick } from '@/screens/game/useHoldPick';

/** A spot drawn on the picture: a judged tap, or the one being chosen. */
export interface PointMarker extends PointSpot {
  tone: 'right' | 'wrong' | 'chosen';
  /** Whose tap it is, shown under it. */
  label?: string;
}

const MARKER_TONE: Record<PointMarker['tone'], string> = {
  right: 'bg-green-400',
  wrong: 'bg-red-400',
  chosen: 'bg-accent',
};

/** The largest box of the picture's own proportions that fits the space — so a tap's place
 *  in the box is its place on the picture, never on the space around it. */
function fitted(
  space: { width: number; height: number },
  picture: { width: number; height: number },
) {
  if (!picture.width || !picture.height) return null;
  const scale = Math.min(space.width / picture.width, space.height / picture.height);
  return { width: picture.width * scale, height: picture.height * scale };
}

/** A picture-point question's picture (D-106), as big as its space allows: its markers, the
 *  right spot ringed at the tolerance once revealed, and — for whoever answers — a tap that
 *  picks a spot, or a held finger that brings up the loupe to aim with. */
export function PointPicture({
  url,
  markers,
  ring,
  onTap,
  tapLabel,
}: {
  url: string;
  markers: PointMarker[];
  /** The right spot and its tolerance, shown at the reveal. */
  ring?: PointSpot & { tolerance: number; ratio: number };
  onTap?: (spot: PointSpot) => void;
  /** What a tap does, for a screen reader. */
  tapLabel?: string;
}) {
  const space = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const [natural, setNatural] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const element = space.current;
    if (!element) return;
    const measure = () => setRoom({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const box = fitted(room, natural);
  const pick = useHoldPick((spot) => onTap?.(spot));

  return (
    <div ref={space} className="flex min-h-0 w-full flex-1 items-center justify-center">
      <Box
        className={cn(
          'relative block select-none p-0',
          // A finger drags the aim, never the page; two fingers still zoom the page.
          onTap && 'cursor-crosshair touch-pinch-zoom',
        )}
        style={box ?? { width: 0, height: 0 }}
        {...(onTap ? { picking: pick.handlers, label: tapLabel ?? '' } : {})}
      >
        <img
          src={url}
          alt=""
          draggable={false}
          onLoad={(event) =>
            setNatural({
              width: event.currentTarget.naturalWidth,
              height: event.currentTarget.naturalHeight,
            })
          }
          className="h-full w-full rounded-md [-webkit-touch-callout:none]"
        />
        {ring ? (
          <span
            aria-hidden="true"
            className="-translate-x-1/2 -translate-y-1/2 absolute rounded-full border-2 border-green-400"
            style={{
              left: `${ring.x * 100}%`,
              top: `${ring.y * 100}%`,
              width: `${((2 * ring.tolerance) / ring.ratio) * 100}%`,
              height: `${2 * ring.tolerance * 100}%`,
            }}
          />
        ) : null}
        {markers.map((marker) => (
          <span
            key={`${marker.tone}:${marker.x}:${marker.y}:${marker.label ?? ''}`}
            className="-translate-x-1/2 -translate-y-1/2 absolute flex flex-col items-center"
            style={{ left: `${marker.x * 100}%`, top: `${marker.y * 100}%` }}
          >
            <span
              className={cn(
                'size-4 rounded-full border-2 border-ink-000 shadow-2',
                MARKER_TONE[marker.tone],
              )}
            />
            {marker.label ? (
              <span className="mt-0.5 whitespace-nowrap rounded-sm bg-surface-3 px-1 text-xs">
                {marker.label}
              </span>
            ) : null}
          </span>
        ))}
      </Box>
      {onTap && pick.aim?.held ? (
        <Loupe url={url} aim={pick.aim} naturalWidth={natural.width} />
      ) : null}
    </div>
  );
}

/** The picture's own box: a button for whoever answers on it, a plain box for everyone
 *  else. */
function Box({
  className,
  style,
  picking,
  label,
  children,
}: {
  className: string;
  style: CSSProperties;
  picking?: ReturnType<typeof useHoldPick>['handlers'];
  label?: string;
  children: ReactNode;
}) {
  if (!picking) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }
  return (
    <button type="button" aria-label={label} className={className} style={style} {...picking}>
      {children}
    </button>
  );
}
