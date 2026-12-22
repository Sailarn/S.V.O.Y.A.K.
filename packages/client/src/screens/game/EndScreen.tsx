import type { BoardRound, GameStats, Role, SeatView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { ResultRows, ScoreDynamics } from '@/screens/game/Results';

/** How much of the game actually got played, across every round including the final: the
 *  questions whose answer was shown. A cell only taken off (a final theme struck, the host's
 *  edit of the board) does not count. */
export function questionsPlayedIn(rounds: BoardRound[]): number {
  return rounds
    .flatMap((round) => round.themes)
    .flatMap((theme) => theme.questions)
    .filter((question) => question.opened).length;
}

/** Drawn where the board was, once the last round has nothing left to play (D-50: the
 *  frame stays, only the stage changes): the final standings with what each player did over
 *  the whole game, and their score round by round (D-92). Closing the game itself is not a
 *  control here — it is the same "remove" the host already has in the side panel for the
 *  whole life of the room, not a second way to do the one thing. */
export function EndScreen({
  seats,
  rounds,
  stats,
  role,
}: {
  seats: SeatView[];
  rounds: BoardRound[];
  stats: GameStats;
  role: Role;
}) {
  const { t } = useTranslation();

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
        <ResultRows seats={seats} stats={stats} />
      </div>
      <div className="flex w-full desk:max-w-110">
        <ScoreDynamics seats={seats} stats={stats} rounds={rounds} />
      </div>

      <p className="text-fg-muted text-sm">{t(role === 'host' ? 'end.hostNote' : 'end.note')}</p>
    </div>
  );
}
