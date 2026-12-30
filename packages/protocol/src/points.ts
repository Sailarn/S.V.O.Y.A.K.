/** Picture-point questions (`answerType="point"`, D-106): the answer is a spot on the
 *  question's picture, as fractions of its width and height — SIGame's own rule
 *  (`AnswerChecker.IsPointAnswerRight`). */

/** A spot on a picture: 0 to 1 across, 0 to 1 down. */
export interface PointSpot {
  x: number;
  y: number;
}

/** A spot as somebody tapped it, with the width to height of the picture under their finger. */
export interface TappedSpot extends PointSpot {
  ratio?: number;
}

/** The right spot, and the picture's width to its height — what keeps the tolerance round
 *  on the real picture rather than stretched with it. Null when the pack leaves it out. */
export interface RightPoint extends PointSpot {
  ratio: number | null;
}

/** However close a pack asks for, a tap is never judged closer than this. */
export const MIN_POINT_TOLERANCE = 0.02;

/** A tap as a player made it, on the open question — judged, so public. */
export interface PointTap extends TappedSpot {
  seat: number;
  right: boolean;
}

/** A picture-point question, on the open question: how close counts (a fraction of the
 *  picture's height, or of its width when the pack names no ratio), that ratio, and every
 *  judged tap so far: a wrong one stays up for whoever answers next. */
export interface PointQuestion {
  tolerance: number;
  ratio: number | null;
  taps: PointTap[];
}

/** The pack's right answer, `x,y` or `x,y,ratio` — null when it is not one. */
export function parseRightPoint(answer: string | undefined): RightPoint | null {
  const parts = (answer ?? '').split(',').map((part) => Number(part.trim()));
  if (parts.length < 2 || parts.length > 3 || parts.some((part) => !Number.isFinite(part))) {
    return null;
  }
  const [x = 0, y = 0, ratio = 0] = parts;
  return { x, y, ratio: ratio > 0 ? ratio : null };
}

/** The tolerance a pack's `answerDeviation` comes to. */
export function pointTolerance(deviation: number | undefined): number {
  return Math.max(MIN_POINT_TOLERANCE, deviation ?? 0);
}

/** How far a tap is from the right spot, in the tolerance's own measure: "far" means the same
 *  in every direction on the real picture. The pack's ratio measures by the picture's height,
 *  SIGame's rule. Without one (our own editor writes none) it is measured by the width, as
 *  the editor draws the circle, by the picture the tap was made on. */
export function distanceFromRight(tap: TappedSpot, right: RightPoint): number {
  const dx = tap.x - right.x;
  const dy = tap.y - right.y;
  if (right.ratio !== null) return Math.hypot(dx * right.ratio, dy);
  return Math.hypot(dx, dy / (tap.ratio ?? 1));
}

/** Whether a tap is close enough. */
export function isPointRight(tap: TappedSpot, right: RightPoint, tolerance: number): boolean {
  return distanceFromRight(tap, right) <= tolerance;
}

/** A tap as an everyone-answers question keeps it until judged: as its typed answer. */
export function spotAsAnswer({ x, y, ratio }: TappedSpot): string {
  return [x, y, ...(ratio === undefined ? [] : [ratio])].map((part) => part.toFixed(4)).join(',');
}

/** A tap back from its typed answer — null when the seat sent nothing like one. */
export function spotFromAnswer(answer: string | null | undefined): TappedSpot | null {
  const spot = parseRightPoint(answer ?? undefined);
  if (!spot) return null;
  const { x, y, ratio } = spot;
  return ratio === null ? { x, y } : { x, y, ratio };
}
