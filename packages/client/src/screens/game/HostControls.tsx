import type { RoomView } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { Switch } from '@/components/forms/Switch';
import { useCopy } from '@/lib/useCopy';
import { roomRoute } from '@/routes';
import { GameFlowTier } from '@/screens/game/GameFlowTier';
import { PanelTier } from '@/screens/game/PanelTier';

/** Everything the host's side panel can ask the room to do. */
export interface HostActions {
  onStart: () => void;
  onRemove: () => void;
  onOpenPack: () => void;
  onArmBuzzers: () => void;
  onJudge: (correct: boolean) => void;
  onJudgeSeat: (seat: number, correct: boolean) => void;
  onContinue: () => void;
  onGiveUp: () => void;
  /** Switches sound between every device and watchers' screens only (D-57). */
  onWatchersOnlySound: (on: boolean) => void;
}

function StartTier({
  room,
  ready,
  onStart,
}: {
  room: RoomView;
  ready: number;
  onStart: () => void;
}) {
  const { t } = useTranslation();

  return (
    <PanelTier>
      <Button variant="accept" size="xl" block icon="play" onClick={onStart}>
        {t('lobby.start')}
      </Button>
      <span className="text-center text-sm text-fg-muted">
        {t('lobby.readyCount', { ready, players: room.seatCount })}
      </span>
    </PanelTier>
  );
}

/** What the host can do: start the game (or, once it has, drive the open question forward),
 *  invite, look inside the pack, and close the game. */
export function HostControls({
  room,
  ready,
  actions,
}: {
  room: RoomView;
  ready: number;
  actions: HostActions;
}) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      {room.game ? (
        <GameFlowTier room={room} actions={actions} />
      ) : (
        <StartTier room={room} ready={ready} onStart={actions.onStart} />
      )}

      <PanelTier>
        <span className="sv-label">{t('lobby.roomTools')}</span>
        <div className="flex flex-wrap gap-1">
          <IconButton
            icon="eye"
            label={t('inspector.open')}
            reveal
            hintSide="up"
            onClick={actions.onOpenPack}
          />
          <IconButton
            icon={copied === 'link' ? 'check' : 'user-plus'}
            label={copied === 'link' ? t('lobby.copied') : t('lobby.invite')}
            reveal
            hintSide="up"
            onClick={() => copy('link', `${window.location.origin}${roomRoute(room.roomId)}`)}
          />
          {confirming ? (
            <>
              <Button variant="danger" size="sm" icon="x" onClick={actions.onRemove}>
                {t('lobby.removeYes')}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                {t('lobby.removeNo')}
              </Button>
            </>
          ) : (
            <IconButton
              icon="x"
              label={t('lobby.remove')}
              variant="danger"
              reveal
              hintSide="up"
              onClick={() => setConfirming(true)}
            />
          )}
        </div>
        {confirming ? <span className="text-sm text-red-300">{t('lobby.removeSure')}</span> : null}
        <Switch
          checked={room.rules.watchersOnlySound}
          label={t('newGame.watchersOnlySound')}
          onChange={actions.onWatchersOnlySound}
        />
      </PanelTier>
    </>
  );
}
