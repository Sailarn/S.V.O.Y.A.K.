import {
  MIN_POINT_TOLERANCE,
  parseRightPoint,
  pointTolerance,
  type RightPoint,
} from '@svoyak/protocol';
import {
  type ContentItemView,
  contentItemsAt,
  itemView,
  type QuestionSettings,
  type XmlElement,
} from '@svoyak/siq/document';
import type { PointRing } from '@/screens/game/PointMarks';

/** Where a spot stands when the pack names none. */
const MIDDLE: RightPoint = { x: 0.5, y: 0.5, ratio: null };

/** A point question's right spot and how close counts, as the game judges by them. */
export function rightRing(settings: QuestionSettings): PointRing {
  const right = parseRightPoint(settings.right[0]) ?? MIDDLE;
  return { ...right, tolerance: pointTolerance(settings.deviation ?? undefined) };
}

/** The picture a point question is answered on: its last one, as the game takes it. */
export function pointPicture(question: XmlElement): ContentItemView | null {
  const pictures = contentItemsAt(question, ['question'])
    .map(itemView)
    .filter((view) => view.kind === 'image');
  return pictures.at(-1) ?? null;
}

/** The largest tolerance on a square picture, taken until the real one has loaded. */
const SQUARE_LARGEST = 0.5;

/** The largest tolerance worth offering: its circle still fits the picture, whose width to
 *  height is `shape` (null until it has loaded). */
export function largestTolerance(shape: number | null, { ratio }: PointRing): number {
  if (shape === null) return SQUARE_LARGEST;
  const shorterSide = ratio === null ? Math.min(1, 1 / shape) : Math.min(shape, 1);
  return Math.max(MIN_POINT_TOLERANCE, Math.floor((shorterSide / 2) * 1000) / 1000);
}
