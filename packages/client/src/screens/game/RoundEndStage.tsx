import type { BoardRound, GameStats, SeatView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { ResultRows, ScoreDynamics } from '@/screens/game/Results';
import { VoiceChatLink } from '@/screens/game/VoiceChatLink';

/** A round that is over (D-92): the lobby and the end screen in one — the standings with
 *  what each player did this round, the score round by round, and who is ready for the
 *  next. The host starts it when the table is. */
export function RoundEndStage({
  roundIndex,
  rounds,
  seats,
  stats,
  voiceLink,
}: {
  roundIndex: number;
  rounds: BoardRound[];
  seats: SeatView[];
  stats: GameStats;
  voiceLink: string | null;
}) {
  const { t } = useTranslation();
  const name = rounds[roundIndex]?.name.trim() ?? '';
  const named = name !== '' && !/^\d+$/.test(name);
  const ready = seats.filter((seat) => seat.ready).length;

  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center gap-3 overflow-y-auto p-3 text-center">
      <div className="flex w-full flex-col gap-1 desk:max-w-[60ch]">
        <span className="font-display font-bold text-2xl text-ink-000 tracking-display">
          {t('roundEnd.title', { number: roundIndex + 1 })}
        </span>
        {named ? <span className="text-fg-secondary">{name}</span> : null}
      </div>

      <div className="flex w-full flex-col gap-1.5 desk:max-w-110">
        <span className="sv-label self-start">{t('roundEnd.standings')}</span>
        <ResultRows seats={seats} stats={stats} round={roundIndex} />
      </div>
      <div className="flex w-full desk:max-w-110">
        <ScoreDynamics seats={seats} stats={stats} rounds={rounds} />
      </div>

      <p className="flex items-center gap-1.5 text-fg-muted text-sm">
        <Icon name="check" size={14} />
        {t('lobby.readyCount', { ready, players: seats.length })}
      </p>
      <p className="text-fg-muted text-sm">{t('roundEnd.waiting')}</p>
      <VoiceChatLink link={voiceLink} />
    </div>
  );
}
