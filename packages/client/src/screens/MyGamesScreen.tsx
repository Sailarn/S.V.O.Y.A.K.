import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/core/Badge';
import { IconButton } from '@/components/core/IconButton';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { useIndexable } from '@/lib/useIndexable';
import { ScreenTools } from '@/screens/parts/ScreenTools';
import { useReturnToGame } from '@/screens/parts/useReturnToGame';
import { type MyGame, useMyGames } from '@/state/myGames';

const STAGE_TONE = { lobby: 'neutral', playing: 'warn', ended: 'neutral' } as const;

function GameRow({ game }: { game: MyGame }) {
  const { t, i18n } = useTranslation();
  const returnTo = useReturnToGame();
  const lastIn = new Date(game.at).toLocaleString(i18n.language, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return (
    <li>
      <button
        type="button"
        onClick={() => returnTo(game)}
        className="flex w-full cursor-pointer items-center gap-3 rounded-md border border-line-subtle bg-surface-1 px-3 py-2 text-left hover:border-line"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-sm">{game.name}</span>
          <span className="block truncate text-fg-muted text-xs">{game.packName}</span>
          <span className="block truncate text-fg-muted text-xs">
            {t(`join.role.${game.role}`)} · {lastIn}
          </span>
        </span>
        <Badge tone={STAGE_TONE[game.stage]}>{t(`myGames.stage.${game.stage}`)}</Badge>
        <span className="text-fg-muted text-sm tabular-nums">
          {game.players}/{game.seats}
        </span>
      </button>
    </li>
  );
}

/** Every game this browser was in that the server still has (D-243): a private game whose link
 *  and PIN are lost is one tap away, back in the same seat. */
export function MyGamesScreen({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const games = useMyGames();
  useIndexable(false);

  return (
    <Screen>
      <ScreenBar>
        <IconButton
          icon="arrow-left"
          label={t('bar.back')}
          variant="quiet"
          size="sm"
          className="phone:size-10"
          onClick={onClose}
        />
        <Wordmark>{t('myGames.title')}</Wordmark>
        <BarSpacer />
        <ScreenTools />
      </ScreenBar>

      <div className="mx-auto flex w-full min-w-0 max-w-160 flex-col gap-3 overflow-y-auto p-4">
        <p className="text-fg-muted text-sm">{t('myGames.hint')}</p>
        {games?.length === 0 ? <p className="text-sm">{t('myGames.empty')}</p> : null}
        <ul className="flex flex-col gap-2">
          {games?.map((game) => (
            <GameRow key={game.roomId} game={game} />
          ))}
        </ul>
      </div>
    </Screen>
  );
}
