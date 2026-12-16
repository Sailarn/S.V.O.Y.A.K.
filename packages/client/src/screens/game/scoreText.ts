/** A score as the table prints it: a negative one with the true minus, `−300`, the same
 *  sign every change and verdict uses. */
export function scoreText(score: number): string {
  return score < 0 ? `−${Math.abs(score)}` : String(score);
}

/** A score change as the table reads it: `+300`, `−400` with the true minus, or `0`. */
export function signed(change: number): string {
  return change > 0 ? `+${change}` : scoreText(change);
}
