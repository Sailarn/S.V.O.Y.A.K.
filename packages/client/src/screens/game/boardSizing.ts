/** A round with few themes is laid out no taller per row than one with this many, so two
 *  themes read as a board rather than two stretched strips. */
export const FEWEST_ROWS_SIZED_FOR = 5;

/** A price cell is never taller than this many times its own width. */
export const TALLEST_CELL_FOR_WIDTH = 1.5;

/** How much of each row the theme name keeps, as the round's widest theme grows — the
 *  same steps the design's own board takes, so a ten-column round still reads as a board
 *  instead of a squeeze (design's `Board.jsx`). */
export function themeWidthPercent(cols: number): number {
  if (cols >= 11) return 13;
  if (cols >= 9) return 15;
  if (cols >= 7) return 22;
  if (cols >= 6) return 30;
  return 38;
}

/** The theme column's own size ceiling — denser boards keep a lower one, the same steps
 *  the design's own board takes (`Board.jsx`'s `themeMax`), so a short name on a crowded
 *  round does not blow up to a size nothing else on that board reaches. */
export function themeMaxFontSize(cols: number): number {
  if (cols >= 9) return 22;
  if (cols >= 7) return 32;
  return 60;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
