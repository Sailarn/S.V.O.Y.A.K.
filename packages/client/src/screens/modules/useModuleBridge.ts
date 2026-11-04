import {
  BRAIN_ONLY_MESSAGES,
  FRAME_BUDGET,
  MODULE_API,
  type ModuleViewer,
  messageBudget,
  type OpenModule,
  type OpenQuestion,
  type Role,
  type RoomView,
  readFromModule,
  type ToModule,
} from '@svoyak/protocol';
import { type RefObject, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { detectLanguage } from '@/i18n';
import type { BundleRead } from '@/lib/modules/bundle';
import { connection, serverNow } from '@/net/connection';
import { postTo, priceOf } from '@/screens/modules/moduleStageParts';

/** Where the bridge stands: the room as it is now, and who this screen is in it. */
interface BridgeSide {
  room: RoomView;
  open: OpenQuestion;
  module: OpenModule;
  role: Role;
  mySeat: number | null;
}

/** The game's side of the bridge on this screen (D-153, D-155): the frame's start, its words
 *  carried to the server — the brain's all of them, every other copy's only its taps — and
 *  what the server says carried back in; every copy but the brain is handed its view, and
 *  every copy the timers. */
export function useModuleBridge(
  frame: RefObject<HTMLIFrameElement | null>,
  read: BundleRead | null,
  side: BridgeSide,
  heardAt: RefObject<number>,
): void {
  const { i18n } = useTranslation();
  const { role, mySeat, module } = side;
  const brain = role === 'host';
  // The frame's messages are answered from the room as it stands when they arrive.
  const latest = useRef(side);
  latest.current = side;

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
      const { room, open, module: cell } = latest.current;
      return {
        t: 'init',
        api: MODULE_API,
        me: viewer,
        players: room.seats.map(({ seat, name, pic }) => ({ seat, name, pic })),
        // Whoever plays the cell: a cat's receiver or an auction's winner, else the picker.
        picker: open.race?.winnerSeat ?? room.game?.pickerSeat ?? null,
        price: priceOf(room, open),
        settings: cell.settings,
        language: detectLanguage([i18n.language]),
        assets,
        ...(brain ? { content: cell.content } : {}),
        ...(brain && cell.saved !== undefined ? { saved: cell.saved } : {}),
        ...(!brain && cell.view !== undefined ? { view: cell.view } : {}),
      };
    };
    const withinBudget = messageBudget(FRAME_BUDGET);
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      heardAt.current = Date.now();
      // A flood is dropped unread, before it costs this page or the server anything.
      if (!withinBudget()) return;
      const message = readFromModule(event.data);
      if (!message) return;
      if (message.t === 'ready') {
        post(initFor());
        if (latest.current.room.game?.pausedSince != null) post({ t: 'freeze', frozen: true });
      } else if (message.t === 'input') connection.send({ t: 'module_input', data: message.data });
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
  }, [read, brain, role, mySeat, i18n.language, frame, heardAt]);

  const paused = side.room.game?.pausedSince != null;
  useEffect(() => {
    postTo(frame.current, { t: 'freeze', frozen: paused });
  }, [paused, frame]);

  const viewKey = JSON.stringify(module.view ?? null);
  const timersKey = JSON.stringify(module.timers);
  // biome-ignore lint/correctness/useExhaustiveDependencies: posted when the view's content changes, not its object.
  useEffect(() => {
    if (brain || module.view === undefined) return;
    postTo(frame.current, { t: 'view', view: module.view });
  }, [viewKey, brain]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: posted when the timers change, not their object.
  useEffect(() => {
    for (const [name, timer] of Object.entries(module.timers)) {
      const running = timer.runningSince !== null;
      const remainingMs = running
        ? Math.max(0, timer.remainingMs - (serverNow() - (timer.runningSince ?? 0)))
        : timer.remainingMs;
      postTo(frame.current, { t: 'timer', name, remainingMs, running });
    }
  }, [timersKey]);
}
