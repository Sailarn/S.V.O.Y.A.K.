import type { GameView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { BoardStage } from '@/screens/game/BoardStage';
import { useBoardEditing } from '@/state/boardEditing';

/** The host's board, open for editing (D-62): the same board with every cell answering a
 *  tap — a played one comes back, an unplayed one goes away — under a bar that says so and
 *  ends it. Each tap is undone by tapping again, so nothing here asks first. */
export function BoardEditor({
  game,
  onSetCell,
}: {
  game: GameView;
  onSetCell: (themeIndex: number, questionIndex: number, played: boolean) => void;
}) {
  const { t } = useTranslation();
  const setEditing = useBoardEditing((state) => state.setEditing);

  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-2">
      <div className="flex shrink-0 items-center gap-2 rounded-md border border-dashed border-line px-3 py-2">
        <span className="min-w-0 flex-1 text-fg-secondary text-sm">{t('tools.board.editing')}</span>
        <Button variant="primary" size="sm" icon="check" onClick={() => setEditing(false)}>
          {t('tools.board.done')}
        </Button>
      </div>
      <div className="min-h-0 flex-1">
        <BoardStage game={game} cellAction={{ kind: 'edit', onSetPlayed: onSetCell }} />
      </div>
    </div>
  );
}
