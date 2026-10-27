import type { RoomView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/core/Badge';
import type { HostActions } from '@/screens/game/HostControls';
import {
  CONFIRMED_TOOLS,
  opensView,
  TOOL_ICONS,
  type ToolId,
} from '@/screens/game/tools/hostTools';
import { ToolRow } from '@/screens/game/tools/ToolRow';
import { toolState } from '@/screens/game/tools/toolState';
import { useHostEditing } from '@/state/hostEditing';

export type SheetActions = Pick<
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

export type ToolActions = SheetActions & {
  /** Closes the sheet — for a tool whose work happens on the stage itself. */
  onClose: () => void;
};

/** One tool of the menu, drawn as its row. Tools that confirm first or open a view of
 *  their own are handed back to the sheet (`onOpen`); the rest act at once. */
export function ToolEntry({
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
