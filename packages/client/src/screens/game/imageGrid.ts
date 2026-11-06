/** The shape a picture is taken to have until it says otherwise: a photo's, a screenshot's. */
export const PICTURE_ASPECT = 4 / 3;

/** The room between pictures in a grid, in pixels. */
export const GRID_GAP_PX = 8;

export interface GridShape {
  columns: number;
  rows: number;
}

/** How several pictures share a box so each comes out as big as it can: every number of
 *  columns tried, the one whose cell holds the largest picture of that shape kept. A wide box
 *  puts them in a row, a tall one in a column, a square one in a square. Before the box is
 *  measured, up to three in a row. */
export function bestGrid(
  count: number,
  box: { width: number; height: number },
  aspect = PICTURE_ASPECT,
): GridShape {
  if (box.width <= 0 || box.height <= 0) {
    const columns = Math.min(Math.max(count, 1), 3);
    return { columns, rows: Math.ceil(count / columns) };
  }
  let best: GridShape = { columns: 1, rows: count };
  let bestWidth = 0;
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const cellWidth = (box.width - (columns - 1) * GRID_GAP_PX) / columns;
    const cellHeight = (box.height - (rows - 1) * GRID_GAP_PX) / rows;
    const pictureWidth = Math.min(cellWidth, cellHeight * aspect);
    if (pictureWidth > bestWidth) {
      best = { columns, rows };
      bestWidth = pictureWidth;
    }
  }
  return best;
}
