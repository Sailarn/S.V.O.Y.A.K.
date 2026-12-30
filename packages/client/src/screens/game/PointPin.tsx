import type { PointSpot, SeatView } from '@svoyak/protocol';
import { cn } from '@/lib/cn';
import { playerFillClass } from '@/screens/game/playerColor';

/** A spot marked on the picture: a judged tap, or the one being chosen. */
export interface PointMarker extends PointSpot {
  tone: 'right' | 'wrong' | 'chosen';
  /** Whose tap it is: the pin has their colour, their name only a screen reader says. */
  player?: Pick<SeatView, 'name' | 'color'>;
}

/** The head of a pin that is nobody's. */
const HEAD_TONE: Record<PointMarker['tone'], string> = {
  right: 'bg-green-400',
  wrong: 'bg-red-400',
  chosen: 'bg-accent',
};

/** A pin stuck in the picture, its tip on the spot: the head in its player's own colour, so
 *  who tapped where is read off their picture's border, and nothing but a needle is covered. */
export function PointPin({ marker }: { marker: PointMarker }) {
  return (
    <span
      {...(marker.player
        ? { role: 'img', 'aria-label': marker.player.name }
        : { 'aria-hidden': true })}
      className="-translate-x-1/2 -translate-y-full pointer-events-none absolute flex flex-col items-center"
      style={{ left: `${marker.x * 100}%`, top: `${marker.y * 100}%` }}
    >
      <span
        className={cn(
          'relative z-1 size-3 rounded-full border border-ink-1000 shadow-2',
          playerFillClass(marker.player?.color) || HEAD_TONE[marker.tone],
        )}
      />
      {/* Its pale edge follows the needle's own shape, so it is seen on a dark picture too. */}
      <span className="-mt-px [filter:drop-shadow(0_0_1px_var(--ink-000))_drop-shadow(0_0_1px_var(--ink-000))]">
        <span className="block h-3 w-0.5 bg-ink-1000 [clip-path:polygon(0_0,100%_0,75%_100%,25%_100%)]" />
      </span>
    </span>
  );
}
