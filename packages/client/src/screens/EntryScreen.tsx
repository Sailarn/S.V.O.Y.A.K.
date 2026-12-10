import { ServiceMode } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Avatar } from '@/components/core/Avatar';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { Logo } from '@/components/Logo';
import { Menu, MenuButton } from '@/components/menu/MenuButton';
import { BarSpacer, Screen, ScreenBar } from '@/components/Screen';
import { appVersion } from '@/lib/appVersion';
import { useLayout } from '@/lib/useLayout';
import { connection } from '@/net/connection';
import { ROUTES } from '@/routes';
import { ConnectionBadge } from '@/screens/parts/ConnectionBadge';
import { ContinueCard } from '@/screens/parts/ContinueCard';
import { MyGames } from '@/screens/parts/MyGames';
import { ScreenTools } from '@/screens/parts/ScreenTools';
import { ServiceNotice } from '@/screens/parts/ServiceNotice';
import { useAccount } from '@/state/account';
import { useConnection } from '@/state/connection';
import { useMyGames } from '@/state/myGames';
import { useServiceState } from '@/state/service';

/** The front door: a new game, joining one, and — on a computer — the pack editor (D-117).
 *  No solo play and no sign-up, so the menu does not pretend otherwise. */
export function EntryScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const account = useAccount((state) => state.account);
  const status = useConnection((state) => state.status);
  const retryIn = useConnection((state) => state.retryIn);
  const offline = status === 'offline';
  const service = useServiceState();
  // A stopped server (D-169) starts no game and takes nobody new into one.
  const closed = offline || service.mode !== ServiceMode.open;
  const desk = useLayout() === 'desktop';
  const myGames = useMyGames();
  const [gamesOpen, setGamesOpen] = useState(false);
  const hasGames = !offline && myGames.games.length > 0;

  return (
    <Screen>
      <ScreenBar>
        <Logo size="bar" />
        <BarSpacer />
        <IconButton
          icon="info"
          label={t('bar.about')}
          variant="quiet"
          size="sm"
          className="phone:size-10"
          onClick={() => void navigate(ROUTES.about)}
        />
        <ScreenTools />
        <button
          type="button"
          aria-label={t('bar.profile', { name: account?.name ?? '' })}
          className="flex min-h-8 min-w-0 shrink-0 cursor-pointer items-center gap-2 rounded-sm border-0 bg-transparent p-0 text-fg hover:opacity-85 phone:size-10 phone:justify-center"
          onClick={() => void navigate(ROUTES.profile)}
        >
          <Avatar src={account?.pic} alt={account?.name} size="sm" />
        </button>
        <ConnectionBadge />
      </ScreenBar>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 overflow-y-auto p-6 phone:justify-start phone:gap-5 phone:p-4 phone:pt-14">
        <Logo size="hero" />

        {offline ? (
          <div className="flex w-full max-w-100 items-start gap-3 rounded-lg border border-[#F2445C59] bg-[#F2445C0F] p-3 text-red-300">
            <Icon name="wifi-off" size={20} />
            <span className="text-sm/[1.4] text-fg-muted">
              {retryIn > 0 ? t('offline.note', { seconds: retryIn }) : t('offline.retrying')}
            </span>
          </div>
        ) : null}

        {offline ? null : <ServiceNotice state={service} />}

        {offline ? null : <ContinueCard />}

        <Menu>
          <MenuButton
            variant="primary"
            icon="users"
            disabled={closed}
            onClick={() => void navigate(ROUTES.newGame)}
          >
            {t('menu.newGame')}
          </MenuButton>
          <MenuButton icon="keyboard" disabled={closed} onClick={() => void navigate(ROUTES.join)}>
            {t('menu.joinByPin')}
          </MenuButton>
          <MenuButton icon="book-open" onClick={() => void navigate(ROUTES.guide)}>
            {t('menu.guide')}
          </MenuButton>
          {/* Only when this browser has a game the server still keeps. */}
          {hasGames ? (
            <MenuButton
              icon="bookmark"
              aria-expanded={gamesOpen}
              onClick={() => setGamesOpen((open) => !open)}
            >
              {t('menu.myGames', { count: myGames.games.length })}
            </MenuButton>
          ) : null}
          {/* Not held back offline: the editor needs no server (D-109). */}
          {desk ? (
            <MenuButton icon="pencil" onClick={() => void navigate(ROUTES.editor)}>
              {t('menu.editor')}
            </MenuButton>
          ) : null}
        </Menu>

        {hasGames && gamesOpen ? <MyGames games={myGames.games} onForget={myGames.forget} /> : null}

        {offline ? (
          <Button icon="refresh-cw" onClick={() => connection.retryNow()}>
            {t('offline.retryNow')}
          </Button>
        ) : null}
      </div>

      {/* Clear of an iPhone's rounded corner and home bar: placed on its own, it is not
          kept clear by the screen's padding. */}
      <span className="absolute bottom-[calc(env(safe-area-inset-bottom)+0.5rem)] left-[calc(env(safe-area-inset-left)+0.75rem)] font-mono text-[10px] text-fg-muted">
        {appVersion()}
      </span>
    </Screen>
  );
}
