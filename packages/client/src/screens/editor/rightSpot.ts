import type { QuestionSettings } from '@svoyak/siq/document';

/** Where a spot stands when the pack names none: the picture's middle. */
const MIDDLE = '0.5';

/** A point question's right spot, as the pack writes it — `x,y`, each a fraction of the
 *  picture — or the middle. */
export function rightSpot(settings: QuestionSettings): { x: string; y: string } {
  const [x = MIDDLE, y = MIDDLE] = (settings.right[0] ?? '').split(',').map((part) => part.trim());
  return { x, y };
}
