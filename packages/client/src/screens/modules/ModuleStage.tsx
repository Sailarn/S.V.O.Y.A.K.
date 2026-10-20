import {
  BRAIN_ONLY_MESSAGES,
  MODULE_API,
  type ModuleMedia,
  type ModuleViewer,
  type OpenModule,
  type OpenQuestion,
  type Role,
  type RoomView,
  readFromModule,
  type ToModule,
} from '@svoyak/protocol';
import { folderFor } from '@svoyak/siq';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { detectLanguage } from '@/i18n';
import { BRIDGE_SCRIPT } from '@/lib/modules/bridgeScript';
import type { BundleRead } from '@/lib/modules/bundle';
import { frameDocument } from '@/lib/modules/frameDocument';
import { currentFrameTheme } from '@/lib/modules/frameTheme';
import {
  cellMark,
  hasHung,
  markRunning,
  PING_MS,
  tabStorage,
  wasRunning,
} from '@/lib/modules/frameWatch';
import type { TableScreen } from '@/lib/modules/localTable';
import { loadPackModule } from '@/lib/modules/packModule';
import { connection, serverNow } from '@/net/connection';
import { mediaUrl } from '@/net/packs';
import { PlayerModuleControls } from '@/screens/modules/ModuleControls';
import { ModuleMediaPlayer, mediaKind } from '@/screens/modules/ModuleMediaPlayer';

/** What the game draws around the stage, from the open module as this screen sees it. */
export function moduleScreen(module: OpenModule): TableScreen {
  return {
    controls: module.controls,
    race: module.race,
    answers: module.answers ?? {},
    proposal: module.proposal,
    media: module.media ?? null,
  };
}

/** Where a module's media is: one of its own assets, or a file of the pack's `Audio/`. */
function mediaSource(
  media: ModuleMedia,
  packId: string,
  assets: Record<string, string>,
): string | undefined {
  const { source } = media;
  return 'asset' in source
    ? assets[source.asset]
    : mediaUrl(packId, `${folderFor('audio')}/${source.file}`);
}

/** Tells the module's frame something, once it is there. */
function postTo(frame: HTMLIFrameElement | null, message: ToModule): void {
  frame?.contentWindow?.postMessage(message, '*');
}

/** The name of the pack's module `ref` in this screen's language, once it is read — and the
 *  module read ahead of its stage. */
export function useModuleName(packId: string, ref: string | null): string | undefined {
  const { i18n } = useTranslation();
  const [read, setRead] = useState<BundleRead | null>(null);
  useEffect(() => {
    setRead(null);
    if (!ref) return;
    let current = true;
    void loadPackModule(packId, ref).then((loaded) => {
      if (current) setRead(loaded);
    });
    return () => {
      current = false;
    };
  }, [packId, ref]);
  return read?.ok ? read.bundle.manifest.name[detectLanguage([i18n.language])] : undefined;
}

/** The open cell's price on the board. */
function priceOf(room: RoomView, open: OpenQuestion): number {
  const game = room.game;
  return (
    game?.rounds[game.roundIndex]?.themes[open.themeIndex]?.questions[open.questionIndex]?.price ??
    0
  );
}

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
  const { t, i18n } = useTranslation();
  const [read, setRead] = useState<BundleRead | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const brain = role === 'host';
  const mark = cellMark(room.roomId, [
    room.game?.roundIndex ?? 0,
    open.themeIndex,
    open.questionIndex,
  ]);
  // Running when this tab's page last went: maybe the module hung it (D-154). Asked first.
  const [held, setHeld] = useState(() => wasRunning(tabStorage(), mark));
  const [hung, setHung] = useState(false);
  const [starts, setStarts] = useState(0);
  const heardAt = useRef(0);
  // The frame's messages are answered from the room as it stands when they arrive.
  const latest = useRef({ room, open, module });
  latest.current = { room, open, module };

  useEffect(() => {
    let current = true;
    void loadPackModule(room.packId, module.ref).then((loaded) => {
      if (current) setRead(loaded);
    });
    return () => {
      current = false;
    };
  }, [room.packId, module.ref]);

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

  useEffect(() => {
    if (!read?.ok) return;
    const assets = read.bundle.assets;
    const post = (message: ToModule) => postTo(frame.current, message);
    const viewer: ModuleViewer = {
      role: role === 'host' ? 'host' : role === 'player' ? 'player' : 'watcher',
      seat: mySeat,
      brain,
    };
    const initFor = (): ToModule => {
      const { room: now, open: question, module: cell } = latest.current;
      const language = detectLanguage([i18n.language]);
      return {
        t: 'init',
        api: MODULE_API,
        me: viewer,
        players: now.seats.map(({ seat, name, pic }) => ({ seat, name, pic })),
        picker: now.game?.pickerSeat ?? null,
        price: priceOf(now, question),
        settings: cell.settings,
        language,
        assets,
        ...(brain ? { content: cell.content } : {}),
        ...(brain && cell.saved !== undefined ? { saved: cell.saved } : {}),
        ...(!brain && cell.view !== undefined ? { view: cell.view } : {}),
      };
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      heardAt.current = Date.now();
      const message = readFromModule(event.data);
      if (!message) return;
      if (message.t === 'ready') post(initFor());
      else if (message.t === 'input') connection.send({ t: 'module_input', data: message.data });
      else if (brain && BRAIN_ONLY_MESSAGES.has(message.t)) {
        connection.send({ t: 'module_out', message });
      }
    };
    window.addEventListener('message', onMessage);
    const stopHearing = brain
      ? connection.onMessage((message) => {
          if (message.t === 'module_in') post(message.message);
        })
      : () => {};
    return () => {
      window.removeEventListener('message', onMessage);
      stopHearing();
    };
  }, [read, brain, role, mySeat, i18n.language]);

  // Every copy but the brain draws the view it is handed; every copy may draw the timers.
  const viewKey = JSON.stringify(module.view ?? null);
  const timersKey = JSON.stringify(module.timers);
  // biome-ignore lint/correctness/useExhaustiveDependencies: posted when the view's content changes, not its object.
  useEffect(() => {
    const target = frame.current?.contentWindow;
    if (!target || brain || module.view === undefined) return;
    target.postMessage({ t: 'view', view: module.view } satisfies ToModule, '*');
  }, [viewKey, brain]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: posted when the timers change, not their object.
  useEffect(() => {
    const target = frame.current?.contentWindow;
    if (!target) return;
    for (const [name, timer] of Object.entries(module.timers)) {
      const running = timer.runningSince !== null;
      const remainingMs = running
        ? Math.max(0, timer.remainingMs - (serverNow() - (timer.runningSince ?? 0)))
        : timer.remainingMs;
      target.postMessage({ t: 'timer', name, remainingMs, running } satisfies ToModule, '*');
    }
  }, [timersKey]);

  // While the frame runs, this tab says so, and asks it every two seconds whether its page
  // still does; one silent too long is switched off.
  const running = page !== '' && !held && !hung;
  useEffect(() => {
    if (!running) return;
    markRunning(tabStorage(), mark);
    heardAt.current = Date.now();
    const asking = window.setInterval(() => {
      if (hasHung(heardAt.current, Date.now())) setHung(true);
      else postTo(frame.current, { t: 'ping' });
    }, PING_MS);
    return () => {
      window.clearInterval(asking);
      markRunning(tabStorage(), null);
    };
  }, [running, mark]);
  const startAgain = () => {
    setHeld(false);
    setHung(false);
    setStarts((earlier) => earlier + 1);
  };

  const players = room.seats.map(({ seat, name, pic }) => ({ seat, name, pic }));
  const sounding =
    read?.ok && module.media
      ? mediaSource(module.media, room.packId, read.bundle.assets)
      : undefined;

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
        {held || hung ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center">
            <p className="max-w-md text-amber-300 text-sm">
              {t(hung ? 'module.hung' : 'module.held')}
            </p>
            <Button size="sm" icon="refresh-cw" onClick={startAgain}>
              {t('module.startAgain')}
            </Button>
          </div>
        ) : null}
        {running ? (
          <iframe
            key={starts}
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
