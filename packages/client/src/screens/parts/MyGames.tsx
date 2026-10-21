import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Badge } from '@/components/core/Badge';
import { IconButton } from '@/components/core/IconButton';
import { roomRoute } from '@/routes';
import type { ContinueOffer } from '@/state/continue';
import { useMyGames } from '@/state/myGames';

const STAGE_TONE = { lobby: 'neutral', playing: 'warn', ended: 'neutral' } as const;

function GameRow({ game, onForget }: { game: ContinueOffer; onForget: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <li className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => void navigate(roomRoute(game.roomId))}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-surface-2"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{game.name}</span>
          <span className="block truncate text-xs text-fg-muted">{game.packName}</span>
        </span>
        <Badge tone={STAGE_TONE[game.stage]}>{t(`myGames.stage.${game.stage}`)}</Badge>
        <span className="text-xs text-fg-muted tabular-nums">
          {game.players}/{game.seats}
        </span>
      </button>
      <IconButton
        icon="x"
        label={t('myGames.forget')}
        variant="quiet"
        size="sm"
        onClick={onForget}
      />
    </li>
  );
}

/** Every game this browser was in that the server still has (D-166): a private game whose
 *  link and PIN are lost is one tap away, back in the same seat. */
export function MyGames() {
  const { t } = useTranslation();
  const { games, forget } = useMyGames();
  if (games.length === 0) return null;

  return (
    <section className="flex w-full flex-col gap-1 rounded-lg border border-line-subtle bg-surface-1 p-3 desk:max-w-190 phone:max-w-100">
      <span className="sv-label px-2 pb-1">{t('myGames.title')}</span>
      <ul className="flex flex-col">
        {games.map((game) => (
          <GameRow key={game.roomId} game={game} onForget={() => forget(game.roomId)} />
        ))}
      </ul>
    </section>
  );
}
