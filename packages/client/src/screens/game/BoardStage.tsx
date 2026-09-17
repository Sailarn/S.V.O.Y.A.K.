import type { GameView } from '@svoyak/protocol';
import { useRef } from 'react';
import { cn } from '@/lib/cn';
import { useElementSize } from '@/lib/useElementSize';

const ROW_GAP = 8;

/** How much of each row the theme name keeps, as the round's widest theme grows — the
 *  same steps the design's own board takes, so a ten-column round still reads as a board
 *  instead of a squeeze (design's `Board.jsx`). */
function themeWidthPercent(cols: number): number {
  if (cols >= 11) return 13;
  if (cols >= 9) return 15;
  if (cols >= 7) return 22;
  if (cols >= 6) return 30;
  return 38;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** The board, once the host has started: one row per theme, its name pinned to the left,
 *  a cell per price running the rest of the row — a table, the way SIGame's own board is
 *  shaped, not a grid of columns. A played cell keeps its place and goes blank rather than
 *  disappearing, so a row's shape never shifts as the round empties.
 *
 *  Every price cell in the round is the same size — the round's own widest row decides it
 *  — so a theme with three prices does not get three oversized cells; the row simply ends
 *  early. That also lines every price up in the same column across every theme.
 *
 *  Nothing here has a fixed size. The board is measured and its rows and type scaled to
 *  the space it is actually given, the way SIGame's own board shrinks rather than scrolls
 *  when a round carries more themes or prices than usual. Who is about to pick is a mark
 *  on their own seat in the strip below, and which round this is lives in the screen's own
 *  bar — neither is repeated here.
 *
 *  A cell can be clicked open by the picker, or by the host acting for them — the server
 *  is the one that actually decides, this only offers the click to whoever might be
 *  allowed to make it. Showing what is behind an open cell is a later engine step
 *  (`docs/12-question-engine.md`) — this only marks which one it is. */
export function BoardStage({
  game,
  mayPick,
  onPick,
}: {
  game: GameView;
  /** True for the picker themselves, or for the host acting on their behalf. */
  mayPick: boolean;
  onPick: (themeIndex: number, questionIndex: number) => void;
}) {
  const round = game.rounds[game.roundIndex];
  const container = useRef<HTMLDivElement>(null);
  const { width, height } = useElementSize(container);

  if (!round) return null;

  const rows = round.themes.length;
  const cols = round.themes.reduce((max, theme) => Math.max(max, theme.questions.length), 0);
  const themeWidth = themeWidthPercent(cols);
  const longestThemeName = round.themes.reduce((max, theme) => Math.max(max, theme.name.length), 1);

  // Zero before the first measurement — fall back to something legible for that one
  // frame rather than collapsing every cell to nothing.
  const rowHeight = height > 0 ? (height - (rows - 1) * ROW_GAP) / rows : 64;
  const cellWidth = width > 0 ? ((width * (100 - themeWidth)) / 100 - cols * ROW_GAP) / cols : 80;
  const themeCellWidth = width > 0 ? (width * themeWidth) / 100 : 200;
  const cellShort = Math.min(rowHeight, cellWidth);

  // No floor above what a cramped phone genuinely needs — a round with eight columns on
  // a 375px screen has real cells to fill, not a minimum this component insists on.
  //
  // The theme name wraps onto two lines at most, so the size that fits it is the smaller
  // of what the row's height allows for two lines and what the cell's own width allows
  // for the longest name in the round, at roughly half its length per line — a narrower
  // browser window shrinks this cell's width long before it ever changes its height, and
  // the type has to follow the width down, not just the height.
  const charsPerLine = Math.max(1, Math.ceil(longestThemeName / 2));
  const themeFontFromHeight = rowHeight / 2.6;
  const themeFontFromWidth = themeCellWidth / (charsPerLine * 0.58);
  const themeFontSize = clamp(Math.min(themeFontFromHeight, themeFontFromWidth), 8, 30);
  const priceFontSize = clamp(cellShort * 0.36, 8, 44);
  const cellPadding = clamp(rowHeight * 0.1, 2, 10);
  // A radius that scales down with the cell keeps a small cell a rectangle; a fixed one
  // turns it into a pill the moment the cell itself gets small.
  const cellRadius = clamp(cellShort * 0.09, 2, 6);

  return (
    <div
      ref={container}
      className="flex h-full min-h-0 w-full flex-col overflow-hidden"
      style={{ gap: ROW_GAP }}
    >
      {round.themes.map((theme, themeIndex) => (
        <div
          key={theme.name}
          className="flex min-h-0 min-w-0 items-stretch"
          style={{ height: rowHeight, gap: ROW_GAP }}
        >
          <div
            title={theme.name}
            style={{
              flex: `0 0 ${themeWidth}%`,
              maxWidth: `${themeWidth}%`,
              fontSize: themeFontSize,
              padding: cellPadding,
              borderRadius: cellRadius,
            }}
            className={cn(
              'flex min-w-0 items-center justify-center overflow-hidden text-center',
              'border border-(--cell-theme-border) bg-(--cell-theme-bg) font-ui font-semibold text-fg',
              '[text-shadow:0_2px_4px_#05070B80]',
            )}
          >
            <span className="line-clamp-2 break-words">{theme.name}</span>
          </div>
          {theme.questions.map((question, questionIndex) => {
            const open =
              game.open?.themeIndex === themeIndex && game.open.questionIndex === questionIndex;
            const clickable = mayPick && !question.played && game.open === null;
            return (
              // A picker's board is a pointer/touch surface, the same as SIGame's own —
              // there is no keyboard path through it to support yet.
              // biome-ignore lint/a11y/useKeyWithClickEvents: see above.
              // biome-ignore lint/a11y/noStaticElementInteractions: see above.
              <div
                key={`${theme.name}-${question.price}`}
                onClick={clickable ? () => onPick(themeIndex, questionIndex) : undefined}
                style={{
                  flex: `0 0 ${cellWidth}px`,
                  maxWidth: cellWidth,
                  fontSize: priceFontSize,
                  borderRadius: cellRadius,
                }}
                className={cn(
                  'flex min-w-0 items-center justify-center border font-mono font-bold tabular-nums',
                  '[text-shadow:0_2px_4px_#05070B80]',
                  clickable &&
                    'cursor-pointer hover:border-(--cell-border-hover) hover:bg-(--cell-bg-hover)',
                  open && 'border-accent',
                  question.played
                    ? 'border-transparent bg-transparent'
                    : 'border-(--cell-border) bg-(--cell-bg) text-gold-400',
                )}
              >
                {question.played ? '' : question.price}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
