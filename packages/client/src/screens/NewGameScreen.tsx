import { ServiceMode } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { sendSoundSet } from '@/lib/sound/roomSounds';
import { useIndexable } from '@/lib/useIndexable';
import { useLayout } from '@/lib/useLayout';
import { createRoom } from '@/net/rooms';
import { ServerBusy } from '@/net/serverBusy';
import { roomRoute } from '@/routes';
import { NewGameForm } from '@/screens/parts/NewGameForm';
import { PackPanel } from '@/screens/parts/PackPanel';
import { ScreenTools } from '@/screens/parts/ScreenTools';
import { isReadyToCreate, useNewGame } from '@/state/newGame';
import { useRoom } from '@/state/room';
import { rememberCreatedRoom } from '@/state/roomMemory';
import { useServiceState } from '@/state/service';
import { useSoundSet } from '@/state/soundSet';

/** Screen 2 — New game. Choose a pack, set the rules, create. Whoever creates the game is
 *  its host, and the host never plays, so there is no role row here.
 *
 *  Desktop puts the pack and the rules side by side; the phone stacks them, with a pinned
 *  Create. Only the settings scroll, inside their own panel under their tabs; the pack
 *  scrolls on its own only when it does not fit. Nothing is hidden on the phone.
 *
 *  The pack is only picked here — reading it, checking its media and reporting what is
 *  missing arrives with the importer. */
export function NewGameScreen({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const service = useServiceState();
  const closed = service.mode !== ServiceMode.open;
  const phone = useLayout() === 'phone';
  useIndexable(false);

  const navigate = useNavigate();
  const state = useNewGame();
  const join = useRoom((room) => room.join);
  const ready = isReadyToCreate(state);

  async function create() {
    if (!ready || state.pack === null) return;
    state.setStatus('creating');

    try {
      const room = await createRoom({
        name: state.name.trim(),
        packId: state.pack.packId,
        players: state.players,
        rules: state.rules,
        listed: state.listed,
        ...(state.password === '' ? {} : { password: state.password }),
        ...(state.voiceLink.trim() === '' ? {} : { voiceLink: state.voiceLink.trim() }),
      });
      // Creating a room does not smuggle anyone past its own password: the host enters
      // it like everybody else.
      rememberCreatedRoom(room, state.name.trim());
      // The room plays this device's own sound set (D-103): its sounds go to the room as it
      // opens, without holding anyone up.
      void sendSoundSet(room, useSoundSet.getState());
      join({
        roomId: room.roomId,
        role: 'host',
        ...(state.password === '' ? {} : { password: state.password }),
      });
      // The form outlives this screen: left at 'creating', the next new game would open on
      // the loader.
      state.setStatus('idle');
      void navigate(roomRoute(room.roomId));
    } catch (error) {
      state.setStatus(error instanceof ServerBusy ? 'busy' : 'failed');
    }
  }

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
        <Wordmark>{t('newGame.title')}</Wordmark>
        <BarSpacer />
        <ScreenTools />
      </ScreenBar>

      {/* The page itself never scrolls: the settings scroll inside their own panel, under
          their tabs, and the pack stays put — scrolling on its own only when it does not fit. */}
      <div className="flex min-h-0 flex-1 gap-4 overflow-hidden p-4 desk:flex-row phone:flex-col phone:gap-3 phone:p-3">
        <section className="flex min-w-0 flex-col gap-2 overflow-y-auto desk:min-h-0 desk:flex-1 phone:max-h-[45%] phone:shrink-0">
          <span className="sv-label">{t('newGame.pack')}</span>
          <PackPanel />
        </section>
        <section className="flex min-h-0 min-w-0 flex-col gap-2 desk:w-[430px] desk:shrink-0 phone:flex-1">
          <span className="sv-label">{t('newGame.rules')}</span>
          <NewGameForm />
        </section>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-line-subtle bg-[color-mix(in_oklab,var(--bg-sunken)_40%,transparent)] px-4 py-3">
        {/* A stopped server (D-169) says so here too, the moment it stops. */}
        {closed ? (
          <span className="text-sm text-amber-300">{t(`service.${service.mode}`)}</span>
        ) : null}
        {state.status === 'failed' || state.status === 'busy' ? (
          <span className="text-sm text-amber-300">
            {t(state.status === 'busy' ? 'newGame.busy' : 'newGame.createFailed')}
          </span>
        ) : null}
        <BarSpacer />
        {phone ? null : (
          <Button variant="ghost" size="lg" onClick={onClose}>
            {t('newGame.cancel')}
          </Button>
        )}
        <Button
          variant="primary"
          size="lg"
          icon="check"
          block={phone}
          disabled={!ready || closed || state.status === 'creating'}
          onClick={() => void create()}
        >
          {state.status === 'creating' ? t('newGame.creating') : t('newGame.create')}
        </Button>
      </div>

      {state.status === 'creating' ? (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-(--scrim) text-center backdrop-blur-[6px]">
          <Icon name="refresh-cw" size={28} className="motion-safe:animate-spin" />
          <span className="font-display text-xl font-bold tracking-display">
            {t('newGame.preparing')}
          </span>
        </div>
      ) : null}
    </Screen>
  );
}
