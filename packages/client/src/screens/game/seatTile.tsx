import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { scoreText } from '@/screens/game/scoreText';

/** Every seat is the same box whether somebody sits in it or not: the strip is a row of
 *  places, and a free one must not be a smaller, quieter thing than a taken one. */
/** How a seat's player stands right now (D-195): not in the game — dropped, or in another
 *  app — in a dark red that outranks the rest; passed on the open question, greyed. */
type TileState = 'gone' | 'passed' | null;

const TILE_STATES: Record<NonNullable<TileState>, string> = {
  gone: 'border-[#F2445C59] opacity-80 after:pointer-events-none after:absolute after:inset-0 after:bg-[#F2445C24]',
  passed: 'opacity-60 grayscale',
};

export function Tile({
  empty = false,
  state = null,
  children,
}: {
  empty?: boolean;
  state?: TileState;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'relative flex h-full min-h-32 min-w-0 flex-col items-center gap-1 overflow-hidden rounded-md px-1 pt-4 pb-2',
        empty
          ? 'border border-dashed border-line bg-surface-1/40 text-fg-muted'
          : 'border border-line bg-(image:--player-bg) shadow-2',
        state && TILE_STATES[state],
      )}
    >
      {children}
    </div>
  );
}

/** Name and score keep their own fixed heights, so a two-line nickname and a one-line
 *  nickname produce seats of exactly the same size. */
export function Name({ children, mine = false }: { children: ReactNode; mine?: boolean }) {
  return (
    <span
      className={cn(
        'flex h-9 w-full items-center justify-center overflow-hidden text-center',
        'text-sm/[1.1] font-bold break-words [text-shadow:0_1px_2px_#05070BCC]',
        mine && 'text-accent',
      )}
    >
      <span className="line-clamp-2">{children}</span>
    </span>
  );
}

export function Score({ value }: { value: number }) {
  return (
    <span className="flex h-7 w-full items-center justify-center rounded-[5px] border-2 border-(--player-sum-border) bg-(--player-sum-bg) font-mono text-md font-bold tabular-nums">
      {scoreText(value)}
    </span>
  );
}
