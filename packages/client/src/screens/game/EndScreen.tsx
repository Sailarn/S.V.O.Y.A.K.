import type { BoardRound, Role, SeatView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/core/Avatar';
import { Icon } from '@/components/core/Icon';
import { cn } from '@/lib/cn';

/** Ranked highest score first — ties keep whatever order the seats arrived in, same as
 *  any other stable sort. */
export function standingsOf(seats: SeatView[]): SeatView[] {
  return [...seats].sort((left, right) => right.score - left.score);
}

/** How much of the game actually got played, across every round including the final —
 *  the same `played` flags the board itself is built from, just counted. */
export function questionsPlayedIn(rounds: BoardRound[]): number {
  return rounds
    .flatMap((round) => round.themes)
    .flatMap((theme) => theme.questions)
    .filter((question) => question.played).length;
}

/** Drawn where the board was, once the last round has nothing left to play (D-50: the
 *  frame stays, only the stage changes). Closing the game itself is not a control here —
 *  it is the same "remove" the host already has in the side panel for the whole life of
 *  the room, not a second way to do the one thing. */
export function EndScreen({
  seats,
  rounds,
  role,
}: {
  seats: SeatView[];
  rounds: BoardRound[];
  role: Role;
}) {
  const { t } = useTranslation();
  const standings = standingsOf(seats);

  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center gap-3 overflow-y-auto p-3 text-center">
      <div className="flex w-full flex-col gap-1 desk:max-w-[60ch]">
        <span className="font-display font-bold text-2xl text-ink-000 tracking-display">
          {t('end.title')}
        </span>
        <span className="text-fg-muted text-sm">
          {t('end.questionsPlayed', { count: questionsPlayedIn(rounds) })}
        </span>
      </div>

      <div className="flex w-full flex-col gap-1.5 desk:max-w-110">
        <span className="sv-label self-start">{t('end.standings')}</span>
        {standings.map((seat, index) => (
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
            <span className="min-w-0 flex-1 truncate text-left font-semibold">{seat.name}</span>
            <span className="font-mono font-bold tabular-nums">{seat.score}</span>
          </div>
        ))}
      </div>

      <p className="text-fg-muted text-sm">{t(role === 'host' ? 'end.hostNote' : 'end.note')}</p>
    </div>
  );
}
