import { type GameView, isCellLocked } from '@svoyak/protocol';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import { useElementSize } from '@/lib/useElementSize';
import { useFitGroup } from '@/lib/useFitText';
import {
  clamp,
  FEWEST_ROWS_SIZED_FOR,
  TALLEST_CELL_FOR_WIDTH,
  themeMaxFontSize,
  themeWidthPercent,
} from '@/screens/game/boardSizing';
import { ThemeNameCell } from '@/screens/game/ThemeNameCell';

const ROW_GAP = 8;
/** What touching a cell does on this screen: nothing, open it (the picker, or the host for
 *  them), or — the host's board editing — take it off the board or put it back. */
export type CellAction =
  | { kind: 'none' }
  | { kind: 'pick'; onPick: (themeIndex: number, questionIndex: number) => void }
  | {
      kind: 'edit';
      onSetPlayed: (themeIndex: number, questionIndex: number, played: boolean) => void;
    };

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
 *  when a round carries more themes or prices than usual. Who is about to pick is said
 *  in the line above and marked on their seat below, and which round this is lives in the screen's own
 *  bar — neither is repeated here.
 *
 *  A cell can be clicked open by the picker, or by the host acting for them — the server
 *  is the one that actually decides, this only offers the click to whoever might be
 *  allowed to make it. While the host edits the board, every cell answers a tap: a played
 *  one shows its price again, outlined, to be put back; an unplayed one is taken off. A
 *  question waiting its turn in a theme played in order shows a lock, and only the host's
 *  edit reaches it. */
export function BoardStage({ game, cellAction }: { game: GameView; cellAction: CellAction }) {
  const { t } = useTranslation();
  const round = game.rounds[game.roundIndex];
  const container = useRef<HTMLDivElement>(null);
  const { width, height } = useElementSize(container);
  const themeFit = useFitGroup();

  if (!round) return null;

  const rows = round.themes.length;
  const cols = round.themes.reduce((max, theme) => Math.max(max, theme.questions.length), 0);
  const themeWidth = themeWidthPercent(cols);

  // Zero before the first measurement — fall back to something legible for that one
  // frame rather than collapsing every cell to nothing.
  const cellWidth = width > 0 ? ((width * (100 - themeWidth)) / 100 - cols * ROW_GAP) / cols : 80;
  const sizedRows = Math.max(rows, FEWEST_ROWS_SIZED_FOR);
  const rowHeight =
    height > 0
      ? Math.min(
          (height - (sizedRows - 1) * ROW_GAP) / sizedRows,
          cellWidth * TALLEST_CELL_FOR_WIDTH,
        )
      : 64;
  const cellShort = Math.min(rowHeight, cellWidth);

  // No floor above what a cramped phone genuinely needs — a round with eight columns on
  // a 375px screen has real cells to fill, not a minimum this component insists on.
  const priceFontSize = clamp(cellShort * 0.36, 8, 44);
  const cellPadding = clamp(rowHeight * 0.1, 2, 10);
  // A radius that scales down with the cell keeps a small cell a rectangle; a fixed one
  // turns it into a pill the moment the cell itself gets small.
  const cellRadius = clamp(cellShort * 0.09, 2, 6);
  const themeMax = themeMaxFontSize(cols);

  return (
    <div
      ref={container}
      // A board is tapped, never read out: a long press must not select a price or open a
      // phone's copy menu.
      className="flex h-full min-h-0 w-full select-none flex-col justify-center overflow-hidden [-webkit-touch-callout:none]"
      style={{ gap: ROW_GAP }}
    >
      {round.themes.map((theme, themeIndex) => (
        <div
          // A pack's own fixed rows; two themes may share a name.
          // biome-ignore lint/suspicious/noArrayIndexKey: see above.
          key={themeIndex}
          className="flex min-h-0 min-w-0 items-stretch"
          style={{ height: rowHeight, gap: ROW_GAP }}
        >
          <ThemeNameCell
            name={theme.name}
            widthPercent={themeWidth}
            maxFontSize={themeMax}
            padding={cellPadding}
            radius={cellRadius}
            group={themeFit}
          />
          {theme.questions.map((question, questionIndex) => {
            const open =
              game.open?.themeIndex === themeIndex && game.open.questionIndex === questionIndex;
            const editing = cellAction.kind === 'edit';
            // Waiting its turn in a theme played in order: nobody picks it, the host's board
            // edit still takes it off (D-128).
            const locked = !question.played && isCellLocked(theme, questionIndex);
            const onClick =
              cellAction.kind === 'edit'
                ? () => cellAction.onSetPlayed(themeIndex, questionIndex, !question.played)
                : cellAction.kind === 'pick' && !question.played && !locked && game.open === null
                  ? () => cellAction.onPick(themeIndex, questionIndex)
                  : undefined;
            const showsPrice = !question.played || editing;
            return (
              // A picker's board is a pointer/touch surface, the same as SIGame's own —
              // there is no keyboard path through it to support yet.
              // biome-ignore lint/a11y/useKeyWithClickEvents: see above.
              // biome-ignore lint/a11y/noStaticElementInteractions: see above.
              <div
                // A theme's own fixed cells; two of them may share a price (pack 4 does).
                // biome-ignore lint/suspicious/noArrayIndexKey: see above.
                key={questionIndex}
                onClick={onClick}
                title={locked ? t('board.locked') : undefined}
                aria-disabled={locked || undefined}
                style={{
                  flex: `0 0 ${cellWidth}px`,
                  maxWidth: cellWidth,
                  fontSize: priceFontSize,
                  borderRadius: cellRadius,
                }}
                className={cn(
                  'flex min-w-0 items-center justify-center border font-mono font-bold tabular-nums',
                  '[text-shadow:0_2px_4px_#05070B80]',
                  onClick &&
                    'cursor-pointer hover:border-(--cell-border-hover) hover:bg-(--cell-bg-hover)',
                  open && 'border-accent',
                  question.played && editing && 'border-dashed border-line text-fg-muted',
                  question.played && !editing && 'border-transparent bg-transparent',
                  !question.played &&
                    !locked &&
                    'border-(--cell-border) bg-(--cell-bg) text-gold-400',
                  locked && 'gap-[0.2em] border-(--cell-border) bg-(--cell-bg) text-fg-muted',
                )}
              >
                {locked ? <Icon name="lock" size={Math.round(priceFontSize * 0.6)} /> : null}
                {showsPrice ? question.price : ''}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
