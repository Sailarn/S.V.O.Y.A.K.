/** Picture-point questions (`answerType="point"`, D-106): the answer is a spot on the
 *  question's picture, as fractions of its width and height — SIGame's own rule
 *  (`AnswerChecker.IsPointAnswerRight`). */

/** A spot on a picture: 0 to 1 across, 0 to 1 down. */
export interface PointSpot {
  x: number;
  y: number;
}

/** The right spot, and the picture's width to its height — what keeps the tolerance round
 *  on the real picture rather than stretched with it. */
export interface RightPoint extends PointSpot {
  ratio: number;
}

/** However close a pack asks for, a tap is never judged closer than this. */
export const MIN_POINT_TOLERANCE = 0.02;

/** A tap as a player made it, on the open question — judged, so public. */
export interface PointTap extends PointSpot {
  seat: number;
  right: boolean;
}

/** A picture-point question, on the open question: how close counts, the picture's ratio,
 *  and every judged tap so far — a wrong one stays up for whoever answers next. */
export interface PointQuestion {
  tolerance: number;
  ratio: number;
  taps: PointTap[];
}

/** The pack's right answer, `x,y` or `x,y,ratio` — null when it is not one. */
export function parseRightPoint(answer: string | undefined): RightPoint | null {
  const parts = (answer ?? '').split(',').map((part) => Number(part.trim()));
  if (parts.length < 2 || parts.length > 3 || parts.some((part) => !Number.isFinite(part))) {
    return null;
  }
  const [x = 0, y = 0, ratio = 1] = parts;
  return { x, y, ratio: ratio > 0 ? ratio : 1 };
}

/** The tolerance a pack's `answerDeviation` comes to. */
export function pointTolerance(deviation: number | undefined): number {
  return Math.max(MIN_POINT_TOLERANCE, deviation ?? 0);
}

/** Whether a tap is close enough: distance measured with the width scaled by the picture's
 *  ratio, so "close" means the same in every direction on the real picture. */
export function isPointRight(tap: PointSpot, right: RightPoint, tolerance: number): boolean {
  const dx = (tap.x - right.x) * right.ratio;
  const dy = tap.y - right.y;
  return Math.hypot(dx, dy) <= tolerance;
}

/** A tap as an everyone-answers question keeps it until judged: as its typed answer. */
export function spotAsAnswer(spot: PointSpot): string {
  return `${spot.x.toFixed(4)},${spot.y.toFixed(4)}`;
}

/** A tap back from its typed answer — null when the seat sent nothing like one. */
export function spotFromAnswer(answer: string | null | undefined): PointSpot | null {
  const right = parseRightPoint(answer ?? undefined);
  return right ? { x: right.x, y: right.y } : null;
}
