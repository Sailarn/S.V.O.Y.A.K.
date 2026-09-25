import {
  type BoardRound,
  finishedRounds,
  type GameStats,
  type SeatTally,
  type SeatView,
  scoreDynamics,
  tallyIn,
  totalTally,
} from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/core/Avatar';
import { Icon } from '@/components/core/Icon';
import { cn } from '@/lib/cn';

/** Ranked highest score first — ties keep whatever order the seats arrived in, same as
 *  any other stable sort. */
export function standingsOf(seats: SeatView[]): SeatView[] {
  return [...seats].sort((left, right) => right.score - left.score);
}

/** A number with its sign, as a change reads: +800, −200, 0. */
export function signed(value: number): string {
  if (value > 0) return `+${value}`;
  if (value < 0) return `−${Math.abs(value)}`;
  return '0';
}

function changeTone(value: number): string {
  if (value > 0) return 'text-green-400';
  if (value < 0) return 'text-red-300';
  return 'text-fg-muted';
}

/** SIGame's four numbers on one line: right and wrong answers, points won and lost. */
function TallyLine({ tally }: { tally: SeatTally }) {
  const { t } = useTranslation();
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-fg-muted text-xs">
      <span className="flex items-center gap-1" title={t('stats.right')}>
        <Icon name="check" size={12} className="text-green-400" />
        {tally.right}
      </span>
      <span className="flex items-center gap-1" title={t('stats.wrong')}>
        <Icon name="x" size={12} className="text-red-300" />
        {tally.wrong}
      </span>
      <span title={t('stats.won')}>{signed(tally.won)}</span>
      <span title={t('stats.lost')}>{signed(-tally.lost)}</span>
    </span>
  );
}

/** The standings (D-92): place, player, score, and what they did — in one round (`round`),
 *  with how far that round moved their score, or over the whole game. */
export function ResultRows({
  seats,
  stats,
  round,
}: {
  seats: SeatView[];
  stats: GameStats;
  round?: number;
}) {
  return (
    <div className="flex w-full flex-col gap-1.5">
      {standingsOf(seats).map((seat, index) => {
        const tally =
          round === undefined ? totalTally(stats, seat.seat) : tallyIn(stats, round, seat.seat);
        const change =
          round === undefined
            ? null
            : (scoreDynamics(stats, seat.seat).find((step) => step.round === round)?.change ?? 0);
        return (
          <div
            key={seat.seat}
            className="flex items-center gap-2 rounded-md border border-line-subtle bg-surface-1 px-2 py-1.5"
          >
            <span
              className={cn(
                'flex w-6 shrink-0 items-center justify-center font-bold text-sm',
                index === 0 ? 'text-gold-400' : 'text-fg-muted',
              )}
            >
              {index === 0 ? <Icon name="trophy" size={18} /> : index + 1}
            </span>
            <Avatar src={seat.pic} alt={seat.name} size="sm" shape="circle" />
            <span className="flex min-w-0 flex-1 flex-col items-start">
              <span className="w-full truncate text-left font-semibold">{seat.name}</span>
              <TallyLine tally={tally} />
            </span>
            {change === null ? null : (
              <span className={cn('font-mono text-sm tabular-nums', changeTone(change))}>
                {signed(change)}
              </span>
            )}
            <span className="font-mono font-bold tabular-nums">{seat.score}</span>
          </div>
        );
      })}
    </div>
  );
}

/** How each player's score moved round by round (D-92): one column a round that is over,
 *  the score after it and the change from the round before. Nothing before the first
 *  round is over. */
export function ScoreDynamics({
  seats,
  stats,
  rounds,
}: {
  seats: SeatView[];
  stats: GameStats;
  rounds: BoardRound[];
}) {
  const { t } = useTranslation();
  const standings = standingsOf(seats);
  const played = finishedRounds(stats);
  if (played.length === 0) return null;
  const label = (round: number) =>
    rounds[round]?.kind === 'final'
      ? t('stats.final')
      : t('stats.roundShort', { number: round + 1 });

  return (
    <div className="flex w-full flex-col gap-1.5">
      <span className="sv-label self-start">{t('stats.dynamics')}</span>
      <div className="w-full overflow-x-auto rounded-md border border-line-subtle bg-surface-1">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-fg-muted text-xs">
              <th className="px-2 py-1.5 text-left font-normal">{t('stats.player')}</th>
              {played.map((round) => (
                <th key={round} className="px-2 py-1.5 text-right font-normal">
                  {label(round)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {standings.map((seat) => (
              <tr key={seat.seat} className="border-line-subtle border-t">
                <td className="max-w-32 truncate px-2 py-1.5 text-left">{seat.name}</td>
                {scoreDynamics(stats, seat.seat).map((step) => (
                  <td key={step.round} className="px-2 py-1.5 text-right font-mono tabular-nums">
                    <span className="block font-semibold">{step.score}</span>
                    <span className={cn('block text-xs', changeTone(step.change))}>
                      {signed(step.change)}
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
