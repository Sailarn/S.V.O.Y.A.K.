import type { ReactNode } from 'react';
import { ImageGallery } from '@/screens/game/ImageGallery';
import type { PlacedItem } from '@/screens/game/promptStep';

const isPicture = (entry: PlacedItem) => entry.item.kind === 'image';
const isWords = (entry: PlacedItem) => entry.item.kind === 'text' || entry.item.kind === 'html';

/** One step's content on the stage. Its pictures share one grid (`ImageGallery`) rather than
 *  a column each picture shrinks in. With words beside them, the pictures keep their room
 *  and the words scroll in theirs: on the left of a big screen, the pictures on the right; on
 *  top of a phone's, never past three fifths of it, the pictures under them. Without words,
 *  everything stays in its own order, the pictures together where the first one stood. */
export function StepContent({
  entries,
  render,
}: {
  entries: PlacedItem[];
  render: (entry: PlacedItem) => ReactNode;
}) {
  const pictures = entries.filter(isPicture);
  const [first] = pictures;
  if (!first) return <>{entries.map(render)}</>;

  const gallery = <ImageGallery key="pictures" pictures={pictures} render={render} />;
  if (!entries.some(isWords)) {
    return (
      <>
        {entries.map((entry) =>
          entry === first ? gallery : isPicture(entry) ? null : render(entry),
        )}
      </>
    );
  }

  return (
    <div className="flex min-h-0 w-full flex-1 gap-4 desk:flex-row phone:flex-col">
      <div className="flex min-h-0 shrink-0 flex-col items-center justify-center-safe gap-3 overflow-y-auto desk:w-2/5 phone:max-h-[60%]">
        {entries.filter((entry) => !isPicture(entry)).map(render)}
      </div>
      {gallery}
    </div>
  );
}
