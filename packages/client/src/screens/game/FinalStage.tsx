import type { GameView, SeatView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { cn } from '@/lib/cn';

/** SIGame's final on the board (D-73): its themes, the struck ones crossed out, and whose turn
 *  it is to strike the next. Whoever has the turn — or the host, for them — taps a theme to
 *  strike it; a turn shared by players tied on score waits for the host to say who takes it.
 *  The last theme left opens by itself. */
export function FinalStage({
  game,
  seats,
  mySeat,
  isHost,
  onStrike,
  onChooseStriker,
}: {
  game: GameView;
  seats: SeatView[];
  /** Null for the host and watchers; also while the host has the game paused. */
  mySeat: number | null;
  isHost: boolean;
  onStrike: (themeIndex: number) => void;
  onChooseStriker: (seat: number) => void;
}) {
  const { t } = useTranslation();
  const round = game.rounds[game.roundIndex];
  const final = game.final;
  const nameOf = (seat: number) => seats.find((entry) => entry.seat === seat)?.name ?? '';

  if (!round) return null;
  if (!final) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-3 text-center">
        <Icon name="trophy" size={48} />
        <span className="font-bold font-display text-xl tracking-display">
          {t('board.final.title')}
        </span>
        <span className="text-fg-muted text-sm">{t('board.final.nobody')}</span>
      </div>
    );
  }

  const [striker] = final.strikers;
  const tied = final.strikers.length > 1;
  const mayStrike = !tied && striker !== undefined && (isHost || mySeat === striker);

  return (
    // Themes are tapped to strike, never selected as text.
    <div className="flex h-full min-h-0 w-full select-none flex-col items-center gap-3 overflow-y-auto p-3 [-webkit-touch-callout:none]">
      <div className="flex flex-col items-center gap-1 text-center">
        <span className="font-bold font-display text-xl tracking-display">
          {t('board.final.title')}
        </span>
        <span className="text-fg-muted text-sm">
          {tied
            ? t('board.final.tied', { names: final.strikers.map(nameOf).join(', ') })
            : t('board.final.strikes', { name: striker === undefined ? '' : nameOf(striker) })}
        </span>
      </div>
      {tied && isHost ? (
        <div className="flex flex-wrap justify-center gap-2">
          {final.strikers.map((seat) => (
            <Button key={seat} variant="secondary" onClick={() => onChooseStriker(seat)}>
              {nameOf(seat)}
            </Button>
          ))}
        </div>
      ) : null}
      <ul className="grid w-full max-w-2xl grid-cols-1 gap-2 desk:grid-cols-2">
        {round.themes.map((theme, themeIndex) => {
          const struck = theme.questions.every((cell) => cell.played);
          return (
            // The pack's own fixed list of themes; two may share a name.
            // biome-ignore lint/suspicious/noArrayIndexKey: see above.
            <li key={themeIndex}>
              <button
                type="button"
                disabled={struck || !mayStrike}
                onClick={() => onStrike(themeIndex)}
                className={cn(
                  'flex min-h-11 w-full items-center justify-center rounded-md border px-3 py-2 text-center font-semibold',
                  struck
                    ? 'border-transparent text-fg-muted line-through'
                    : 'border-(--cell-border) bg-(--cell-bg) text-fg',
                  !struck &&
                    mayStrike &&
                    'cursor-pointer hover:border-(--cell-border-hover) hover:bg-(--cell-bg-hover)',
                )}
              >
                {theme.name}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
