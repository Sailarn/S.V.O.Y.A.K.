import type { GameView } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/core/Badge';
import { Dialog } from '@/components/feedback/Dialog';
import { roundProgress } from '@/screens/game/tools/roundProgress';
import { ToolRow } from '@/screens/game/tools/ToolRow';

/** Every round of the game, the one on the board marked, each with how much of it has been
 *  played. Picking another asks once, then moves the board there. */
export function RoundPicker({
  game,
  onJump,
}: {
  game: GameView;
  onJump: (roundIndex: number) => void;
}) {
  const { t } = useTranslation();
  const [target, setTarget] = useState<number | null>(null);
  const targetRound = target === null ? undefined : game.rounds[target];

  return (
    <div className="flex flex-col gap-1.5">
      {game.rounds.map((round, index) => {
        const current = index === game.roundIndex;
        const progress = roundProgress(round);
        return (
          <ToolRow
            // A pack's rounds are a fixed list, and their names need not be unique.
            // biome-ignore lint/suspicious/noArrayIndexKey: see above.
            key={index}
            icon={round.kind === 'final' ? 'trophy' : 'arrow-right'}
            title={
              round.kind === 'final'
                ? t('tools.rounds.final', { name: round.name })
                : t('tools.rounds.round', { number: index + 1, name: round.name })
            }
            hint={t('tools.rounds.progress', progress)}
            disabled={current}
            trailing={
              current ? <Badge tone="accent">{t('tools.rounds.current')}</Badge> : undefined
            }
            onClick={() => setTarget(index)}
          />
        );
      })}
      {target !== null && targetRound ? (
        <Dialog
          title={t('tools.rounds.confirmTitle', { name: targetRound.name })}
          description={t('tools.rounds.confirm')}
          confirmLabel={t('tools.rounds.go')}
          cancelLabel={t('lobby.removeNo')}
          onConfirm={() => onJump(target)}
          onCancel={() => setTarget(null)}
        />
      ) : null}
    </div>
  );
}
