import type { OpenModule, OpenQuestion, Role, RoomView } from '@svoyak/protocol';
import { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { BRIDGE_SCRIPT } from '@/lib/modules/bridgeScript';
import { frameDocument } from '@/lib/modules/frameDocument';
import { currentFrameTheme } from '@/lib/modules/frameTheme';
import { cellMark } from '@/lib/modules/frameWatch';
import { connection } from '@/net/connection';
import { PlayerModuleControls } from '@/screens/modules/ModuleControls';
import { ModuleMediaPlayer, mediaKind } from '@/screens/modules/ModuleMediaPlayer';
import {
  mediaSource,
  moduleScreen,
  postTo,
  useModuleBundle,
} from '@/screens/modules/moduleStageParts';
import { useFrameWatch } from '@/screens/modules/useFrameWatch';
import { useModuleBridge } from '@/screens/modules/useModuleBridge';

/** What the stage says instead of the module, by why it is not running. */
const STOPPED_KEYS = { hung: 'module.hung', heavy: 'module.heavy', held: 'module.held' } as const;

/** A module cell in the game (D-153, D-155): the module's frame on the stage, the game's own
 *  controls at its foot. The host's copy is the brain — what it says goes to the server, and
 *  what the server tells it comes back in; every other copy draws the view the server hands
 *  this screen. */
export function ModuleStage({
  room,
  open,
  module,
  role,
  mySeat,
}: {
  room: RoomView;
  open: OpenQuestion;
  module: OpenModule;
  role: Role;
  mySeat: number | null;
}) {
  const { t } = useTranslation();
  const frame = useRef<HTMLIFrameElement>(null);
  const brain = role === 'host';
  const read = useModuleBundle(room.packId, module.ref);
  const mark = cellMark(room.roomId, [
    room.game?.roundIndex ?? 0,
    open.themeIndex,
    open.questionIndex,
  ]);
  const page = useMemo(
    () =>
      read?.ok
        ? frameDocument({
            html: read.bundle.html,
            code: read.bundle.code,
            theme: currentFrameTheme(),
            bridge: BRIDGE_SCRIPT,
          })
        : '',
    [read],
  );
  const watch = useFrameWatch(frame, { mark, loaded: page !== '' });
  useModuleBridge(frame, read, { room, open, module, role, mySeat }, watch.heardAt);

  const players = room.seats.map(({ seat, name, pic }) => ({ seat, name, pic }));
  const sounding =
    read?.ok && module.media
      ? mediaSource(module.media, room.packId, read.bundle.assets)
      : undefined;
  const stopped = watch.off ?? (watch.held ? 'held' : null);

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col gap-2">
      <div className="relative min-h-0 flex-1">
        {read?.ok && module.media && sounding ? (
          <ModuleMediaPlayer
            key={sounding}
            media={module.media}
            url={sounding}
            kind={mediaKind(module.media, read.bundle.manifest.assets)}
            onEnd={brain ? () => postTo(frame.current, { t: 'mediaEnd' }) : undefined}
          />
        ) : null}
        {read && !read.ok ? (
          <p className="text-amber-300 text-sm">{t('module.broken', { ref: module.ref })}</p>
        ) : null}
        {stopped ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center">
            <p className="max-w-md text-amber-300 text-sm">{t(STOPPED_KEYS[stopped])}</p>
            <Button size="sm" icon="refresh-cw" onClick={watch.startAgain}>
              {t('module.startAgain')}
            </Button>
          </div>
        ) : null}
        {watch.running ? (
          <iframe
            key={watch.starts}
            ref={frame}
            title={module.ref}
            sandbox="allow-scripts"
            srcDoc={page}
            className="absolute inset-0 h-full w-full border-0"
          />
        ) : null}
      </div>
      {role === 'player' && mySeat !== null && !open.reveal ? (
        <PlayerModuleControls
          seat={mySeat}
          screen={moduleScreen(module)}
          players={players}
          onUse={(control, value) =>
            connection.send({ t: 'module_use', control, ...(value === undefined ? {} : { value }) })
          }
          onPress={() => connection.send({ t: 'module_press' })}
        />
      ) : null}
    </div>
  );
}
