import { applyPatch, mergeFeed } from '@svoyak/protocol';
import type { StoreApi, UseBoundStore } from 'zustand';
import { deviceStorage } from '@/lib/deviceStorage';
import { noteForLog } from '@/lib/diagnostics/screenNotes';
import { readViewFrom } from '@/lib/diagnostics/viewStamp';
import { connection } from '@/net/connection';
import { joinMemory } from '@/state/joinMemory';
import type { RoomState } from '@/state/room';
import {
  forgetHostKey,
  forgetLastGame,
  forgetMyGame,
  hostKeyFor,
  readLastGame,
  rememberedRoom,
  rememberGame,
} from '@/state/roomMemory';
import { reportToRepeat, seatPreloadAfter } from '@/state/seatPreload';

/** Keeps the room store following the server: what it says lands in the store, and a
 *  connection that comes back asks to be let in again. */
export function followServer(store: UseBoundStore<StoreApi<RoomState>>): void {
  /** Which of the server's views this screen holds (D-206): patches apply to that one only. */
  let viewRev = 0;
  readViewFrom(() => ({ rev: viewRev, room: store.getState().room }));
  /** Keeps the store in step with what the server says, and remembers the way back. */
  connection.onMessage((message) => {
    if (message.t === 'joined') {
      viewRev = 0;
      const hostKey = hostKeyFor(message.room.roomId);
      store.setState({
        status: 'in',
        role: message.role,
        seat: message.seat,
        room: message.room,
        refusedBecause: null,
        removedRoomId: null,
        kickedFromRoomId: null,
        preload: null,
      });
      const lastJoin = joinMemory.lastJoin;
      const password =
        (lastJoin?.roomId === message.room.roomId ? lastJoin.password : undefined) ||
        rememberedRoom(message.room.roomId)?.password;
      rememberGame({
        roomId: message.room.roomId,
        name: message.room.name,
        pin: message.room.pin,
        role: message.role,
        token: message.token,
        left: false,
        ...(hostKey === null ? {} : { hostKey }),
        ...(password ? { password } : {}),
        at: Date.now(),
      });
      const repeat = reportToRepeat(joinMemory.lastPreloadReport, {
        roomId: message.room.roomId,
        roundIndex: message.room.game?.roundIndex,
      });
      if (repeat) {
        const { roomId: _roomId, ...progress } = repeat;
        connection.send({ t: 'preload_progress', ...progress });
      }
    }

    if (message.t === 'seat_preload') {
      store.setState((state) => ({ preload: seatPreloadAfter(state.preload, message) }));
    }

    if (message.t === 'room') {
      viewRev = message.rev;
      store.setState((state) =>
        state.room?.roomId === message.room.roomId
          ? { room: { ...message.room, feed: mergeFeed(state.room.feed, message.feed) } }
          : state,
      );
    }

    if (message.t === 'room_patch') {
      const room = store.getState().room;
      // A patch for a view this screen does not hold would build a room that never was:
      // the whole room is asked for instead.
      if (!room || message.base !== viewRev) {
        noteForLog('resync', { base: message.base, have: viewRev, rev: message.rev });
        connection.send({ t: 'resync' });
        return;
      }
      viewRev = message.rev;
      store.setState({
        room: { ...applyPatch(room, message.ops), feed: mergeFeed(room.feed, message.feed) },
      });
    }

    if (message.t === 'room_removed') {
      forgetHostKey(message.roomId);
      forgetMyGame(message.roomId);
      const memory = readLastGame(deviceStorage());
      if (memory?.roomId === message.roomId) forgetLastGame();
      store.setState({
        status: 'idle',
        room: null,
        role: null,
        seat: null,
        removedRoomId: message.roomId,
      });
    }

    if (message.t === 'kicked') {
      if (joinMemory.lastJoin !== null) forgetMyGame(joinMemory.lastJoin.roomId);
      // Being sent out means this browser stops trying to get back in.
      joinMemory.lastJoin = null;
      forgetLastGame();
      store.setState({
        status: 'idle',
        room: null,
        role: null,
        seat: null,
        kickedFromRoomId: message.roomId,
      });
    }

    if (message.t === 'seat') {
      // The host moved this person: from now on they play from this seat.
      store.setState({ seat: message.seat });
    }

    if (message.t === 'join_refused') {
      store.setState({
        status: 'refused',
        refusedBecause: message.reason,
      });
    }
  });

  /** A connection that comes back asks to be let in again, with the token that restores the
   *  same seat (D-28). Nobody has to press anything. */
  connection.subscribe((state) => {
    if (joinMemory.lastJoin === null) return;
    // A dropped socket means this browser is no longer in the room, whatever it thought.
    if (state.status === 'offline') {
      store.setState({ status: 'idle' });
      return;
    }
    if (state.status === 'online' && store.getState().status === 'idle') {
      store.getState().join(joinMemory.lastJoin);
    }
  });
}
