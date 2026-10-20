import type { RoomView } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/core/Badge';
import { Dialog } from '@/components/feedback/Dialog';
import { Sheet } from '@/components/feedback/Sheet';
import { sendSoundSet } from '@/lib/sound/roomSounds';
import type { HostActions } from '@/screens/game/HostControls';
import { AppealRights } from '@/screens/game/tools/AppealRights';
import {
  CONFIRMED_TOOLS,
  HOST_TOOLS,
  opensView,
  TOOL_ICONS,
  type ToolId,
  type ToolView,
} from '@/screens/game/tools/hostTools';
import { LiveRoomSettings } from '@/screens/game/tools/LiveRoomSettings';
import { PickerChooser } from '@/screens/game/tools/PickerChooser';
import { RoundPicker } from '@/screens/game/tools/RoundPicker';
import { SeatMover } from '@/screens/game/tools/SeatMover';
import { SharePanel } from '@/screens/game/tools/SharePanel';
import { ToolRow } from '@/screens/game/tools/ToolRow';
import { toolState } from '@/screens/game/tools/toolState';
import { SoundMapEditor } from '@/screens/parts/SoundMapEditor';
import { useHostEditing } from '@/state/hostEditing';
import { hostKeyFor } from '@/state/roomMemory';
import { useSoundSet } from '@/state/soundSet';

type SheetActions = Pick<
  HostActions,
  | 'onRemove'
  | 'onRestart'
  | 'onOpenPack'
  | 'onWatchersOnlySound'
  | 'onJumpToRound'
  | 'onSetPicker'
  | 'onMoveSeat'
  | 'onAddSeat'
  | 'onRemoveSeat'
  | 'onLiveRules'
  | 'onSetAccess'
  | 'onSetAppealRight'
  | 'onShowShare'
>;

type ToolActions = SheetActions & {
  /** Closes the sheet — for a tool whose work happens on the stage itself. */
  onClose: () => void;
};

/** One tool of the menu, drawn as its row. Tools that confirm first or open a view of
 *  their own are handed back to the sheet (`onOpen`); the rest act at once. */
function ToolEntry({
  id,
  room,
  actions,
  onOpen,
}: {
  id: ToolId;
  room: RoomView;
  actions: ToolActions;
  onOpen: (id: ToolId) => void;
}) {
  const { t } = useTranslation();
  const state = toolState(id, room);

  const actNow: Partial<Record<ToolId, () => void>> = {
    mediaSound: () => actions.onWatchersOnlySound(!state.switchedOn),
    autoPause: () => actions.onLiveRules({ autoPause: !state.switchedOn }),
    pack: actions.onOpenPack,
    board: () => {
      useHostEditing.getState().setEditing('board');
      actions.onClose();
    },
    scores: () => {
      useHostEditing.getState().setEditing('scores');
      actions.onClose();
    },
  };
  const handsBack = CONFIRMED_TOOLS.has(id) || opensView(id);
  const hint = t(state.unavailableKey ?? state.hintKey);

  return (
    <ToolRow
      icon={TOOL_ICONS[id]}
      title={t(state.titleKey)}
      hint={hint}
      danger={CONFIRMED_TOOLS.has(id)}
      disabled={state.unavailableKey !== undefined}
      trailing={
        state.switchedOn === undefined ? undefined : (
          <Badge tone={state.switchedOn ? 'accept' : 'neutral'}>
            {state.switchedOn ? t('newGame.on') : t('newGame.off')}
          </Badge>
        )
      }
      onClick={() => (handsBack ? onOpen(id) : actNow[id]?.())}
    />
  );
}

/** The host's tools (handoff: «Ще» / the danger zone), in the sections `HOST_TOOLS` lays
 *  out, with a second level for tools that need one. Anything that cannot be taken back
 *  asks first; there is no undo. */
export function HostToolsSheet({
  room,
  actions,
  onClose,
}: {
  room: RoomView;
  actions: SheetActions;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [view, setView] = useState<ToolView | null>(null);
  const [confirming, setConfirming] = useState<ToolId | null>(null);
  const open = (id: ToolId) => (opensView(id) ? setView(id) : setConfirming(id));

  if (view === 'appeals') {
    return (
      <Sheet title={t('tools.items.appeals.title')} onClose={onClose} onBack={() => setView(null)}>
        <AppealRights room={room} onChange={actions.onSetAppealRight} />
      </Sheet>
    );
  }
  if (view === 'rules') {
    return (
      <Sheet title={t('tools.items.rules.title')} onClose={onClose} onBack={() => setView(null)}>
        <LiveRoomSettings
          room={room}
          onLiveRules={actions.onLiveRules}
          onSetAccess={actions.onSetAccess}
        />
      </Sheet>
    );
  }

  if (view === 'share') {
    return (
      <Sheet title={t('tools.items.share.title')} onClose={onClose} onBack={() => setView(null)}>
        <SharePanel
          roomId={room.roomId}
          pin={room.pin}
          shown={room.shareShown}
          onShow={actions.onShowShare}
        />
      </Sheet>
    );
  }

  if (view === 'sounds') {
    return (
      <Sheet title={t('tools.items.sounds.title')} onClose={onClose} onBack={() => setView(null)}>
        {/* The device's own set (D-103): a change is kept for the next game too, and the
            room is sent what it now plays. */}
        <SoundMapEditor
          onMappingChange={() => {
            const hostKey = hostKeyFor(room.roomId);
            if (hostKey)
              void sendSoundSet({ roomId: room.roomId, hostKey }, useSoundSet.getState());
          }}
        />
        {/* The room's sounds are the opening browser's to give (D-41, D-103). */}
        {hostKeyFor(room.roomId) ? null : (
          <p className="text-fg-muted text-sm">{t('sounds.notThisDevice')}</p>
        )}
      </Sheet>
    );
  }

  if (view === 'seats') {
    return (
      <Sheet title={t('tools.items.seats.title')} onClose={onClose} onBack={() => setView(null)}>
        <SeatMover
          seats={room.seats}
          seatCount={room.seatCount}
          onMove={(from, to) => {
            actions.onMoveSeat(from, to);
            onClose();
          }}
          // Seats are taken away from the board, before the final: both hold seats inside.
          {...(room.game?.open || room.game?.final ? {} : { onRemove: actions.onRemoveSeat })}
          onAdd={actions.onAddSeat}
        />
      </Sheet>
    );
  }

  if (view === 'picker' && room.game) {
    return (
      <Sheet title={t('tools.items.picker.title')} onClose={onClose} onBack={() => setView(null)}>
        <PickerChooser
          seats={room.seats}
          pickerSeat={room.game.pickerSeat}
          onChoose={(seat) => {
            actions.onSetPicker(seat);
            onClose();
          }}
        />
      </Sheet>
    );
  }

  if (view === 'round' && room.game) {
    return (
      <Sheet title={t('tools.items.round.title')} onClose={onClose} onBack={() => setView(null)}>
        <RoundPicker
          game={room.game}
          onJump={(roundIndex) => {
            actions.onJumpToRound(roundIndex);
            onClose();
          }}
        />
      </Sheet>
    );
  }

  return (
    <Sheet title={t('tools.title')} note={t('tools.note')} onClose={onClose}>
      {HOST_TOOLS.filter((section) => section.tools.length > 0).map((section) => (
        <section key={section.id} className="flex flex-col gap-1.5">
          <span className="sv-label">{t(`tools.sections.${section.id}`)}</span>
          {section.tools.map((id) => (
            <ToolEntry
              key={id}
              id={id}
              room={room}
              actions={{ ...actions, onClose }}
              onOpen={open}
            />
          ))}
        </section>
      ))}
      {confirming === 'restart' ? (
        <Dialog
          danger
          title={t('tools.items.restart.sure')}
          description={t('tools.items.restart.confirm')}
          confirmLabel={t('tools.items.restart.yes')}
          cancelLabel={t('lobby.removeNo')}
          onConfirm={() => {
            actions.onRestart();
            onClose();
          }}
          onCancel={() => setConfirming(null)}
        />
      ) : null}
      {confirming === 'delete' ? (
        <Dialog
          danger
          title={t('lobby.removeSure')}
          description={t('tools.items.delete.confirm')}
          confirmLabel={t('lobby.removeYes')}
          cancelLabel={t('lobby.removeNo')}
          onConfirm={actions.onRemove}
          onCancel={() => setConfirming(null)}
        />
      ) : null}
    </Sheet>
  );
}
