import { type ReactNode, useRef } from 'react';
import { useElementSize } from '@/lib/useElementSize';
import { bestGrid } from '@/screens/game/imageGrid';
import type { PlacedItem } from '@/screens/game/promptStep';

/** A step's pictures together, in a grid shaped to the room they have (`bestGrid`): side by
 *  side in a wide space, one under another in a tall one — each as big as the grid lets it
 *  be, and none ever squeezed to nothing by the others. */
export function ImageGallery({
  pictures,
  render,
}: {
  pictures: PlacedItem[];
  render: (entry: PlacedItem) => ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { columns, rows } = bestGrid(pictures.length, useElementSize(box));
  return (
    <div
      ref={box}
      // `gap-2` is the grid's `GRID_GAP_PX`.
      className="grid min-h-0 w-full min-w-0 flex-1 gap-2"
      style={{
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
      }}
    >
      {pictures.map((entry) => (
        <div
          key={entry.index}
          className="flex min-h-0 min-w-0 flex-col items-center justify-center"
        >
          {render(entry)}
        </div>
      ))}
    </div>
  );
}
