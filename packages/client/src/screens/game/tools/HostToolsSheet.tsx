import type { RoomView } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/core/Badge';
import { Dialog } from '@/components/feedback/Dialog';
import { Sheet } from '@/components/feedback/Sheet';
import { useCopy } from '@/lib/useCopy';
import { roomRoute } from '@/routes';
import type { HostActions } from '@/screens/game/HostControls';
import {
  CONFIRMED_TOOLS,
  HOST_TOOLS,
  TOOL_ICONS,
  type ToolId,
} from '@/screens/game/tools/hostTools';
import { ToolRow } from '@/screens/game/tools/ToolRow';

type ToolActions = Pick<HostActions, 'onRemove' | 'onOpenPack' | 'onWatchersOnlySound' | 'onPause'>;

/** One tool of the menu, drawn as its row: what pressing it does, and what the row says
 *  about the tool's current state. */
function ToolEntry({
  id,
  room,
  actions,
  onConfirm,
}: {
  id: ToolId;
  room: RoomView;
  actions: ToolActions;
  onConfirm: (id: ToolId) => void;
}) {
  const { t } = useTranslation();
  const { copied, failed, copy } = useCopy();
  const link = `${window.location.origin}${roomRoute(room.roomId)}`;

  const paused = room.game?.pausedSince != null;
  const run: Record<ToolId, () => void> = {
    pause: () => actions.onPause(!paused),
    mediaSound: () => actions.onWatchersOnlySound(!room.rules.watchersOnlySound),
    invite: () => copy('link', link),
    pack: actions.onOpenPack,
    delete: () => onConfirm('delete'),
  };
  // A plain-http address on the LAN is not allowed the clipboard, so the link itself is
  // shown for copying by hand.
  const hint =
    id === 'invite' && copied === 'link'
      ? t('lobby.copied')
      : id === 'invite' && failed === 'link'
        ? link
        : t(`tools.items.${id}.hint`);
  const switchedOn = id === 'mediaSound' ? room.rules.watchersOnlySound : paused;
  const trailing =
    id === 'mediaSound' || id === 'pause' ? (
      <Badge tone={switchedOn ? 'accept' : 'neutral'}>
        {switchedOn ? t('newGame.on') : t('newGame.off')}
      </Badge>
    ) : undefined;
  // The pause row says what pressing it does now: pause a running game, resume a paused one.
  const title =
    id === 'pause' && paused ? t('tools.items.pause.resume') : t(`tools.items.${id}.title`);

  return (
    <ToolRow
      icon={TOOL_ICONS[id]}
      title={title}
      hint={hint}
      danger={CONFIRMED_TOOLS.has(id)}
      trailing={trailing}
      onClick={() => (CONFIRMED_TOOLS.has(id) ? onConfirm(id) : run[id]())}
    />
  );
}

/** The host's tools (handoff: «Ще» / the danger zone), in the sections `HOST_TOOLS` lays
 *  out. Anything that cannot be taken back asks first; there is no undo. */
export function HostToolsSheet({
  room,
  actions,
  onClose,
}: {
  room: RoomView;
  actions: ToolActions;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState<ToolId | null>(null);

  return (
    <Sheet title={t('tools.title')} note={t('tools.note')} onClose={onClose}>
      {HOST_TOOLS.filter((section) => section.tools.length > 0).map((section) => (
        <section key={section.id} className="flex flex-col gap-1.5">
          <span className="sv-label">{t(`tools.sections.${section.id}`)}</span>
          {section.tools.map((id) => (
            <ToolEntry key={id} id={id} room={room} actions={actions} onConfirm={setConfirming} />
          ))}
        </section>
      ))}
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
