import type { JoinRefusedReason, Role, RoomView } from '@svoyak/protocol';
import { create } from 'zustand';
import { connection } from '@/net/connection';
import { useAccount } from '@/state/account';
import { type HostCommands, hostCommands } from '@/state/hostCommands';
import { type JoinRequest, joinMemory } from '@/state/joinMemory';
import { type PlayCommands, playCommands } from '@/state/playCommands';
import { reportPresence } from '@/state/presenceReport';
import { rememberedRoom, rememberGame } from '@/state/roomMemory';
import { followServer } from '@/state/roomSync';
import type { SeatPreloads } from '@/state/seatPreload';

type Status = 'idle' | 'joining' | 'in' | 'refused';

export interface RoomState extends HostCommands, PlayCommands {
  status: Status;
  room: RoomView | null;
  role: Role | null;
  seat: number | null;
  refusedBecause: JoinRefusedReason | null;
  /** The room that was just closed, so whoever is looking at it can be taken away. */
  removedRoomId: string | null;
  /** Set when the host sent this person out, so the screen can say so. */
  kickedFromRoomId: string | null;
  /** How far each seat has loaded the round's media (D-134). */
  preload: SeatPreloads | null;
  join: (request: JoinRequest) => void;
  leave: () => void;
  /** Closes the game for everyone. Only the host is obeyed. */
  removeRoom: () => void;
  /** A player's own signal that they are ready to play. */
  setReady: (ready: boolean) => void;
  /** Says something to everyone in the room. */
  say: (text: string) => void;
  /** Tells the room this person's new name or picture, changed mid-game (D-143). */
  updateProfile: (profile: { name: string; pic: string | null }) => void;
  /** Tells the room how far this screen has loaded the round's media (D-134). */
  reportPreload: (progress: { roundIndex: number; percent: number; failed: number }) => void;
}

/** The room a person is in right now. The server owns the truth; this is the projection
 *  of what it last said. */
export const useRoom = create<RoomState>((set, get) => ({
  ...hostCommands(() => get().role === 'host'),
  ...playCommands(get),
  status: 'idle',
  room: null,
  role: null,
  seat: null,
  refusedBecause: null,
  removedRoomId: null,
  kickedFromRoomId: null,
  preload: null,

  join: ({ roomId, role, password, pin }) => {
    // Asking twice at once is how one person ended up in three seats: the second ask
    // arrives before the first answer, and the server has no way to tell them apart.
    const { status } = get();
    const sameRoom = joinMemory.lastJoin?.roomId === roomId && joinMemory.lastJoin?.role === role;
    if (sameRoom && (status === 'joining' || status === 'in')) return;

    joinMemory.lastJoin = {
      roomId,
      role,
      ...(password === undefined ? {} : { password }),
      ...(pin === undefined ? {} : { pin }),
    };
    set({ status: 'joining', refusedBecause: null });
    const forThisRoom = rememberedRoom(roomId);
    // Every way back in — a reconnect, a reloaded link, «Continue» — brings the password
    // this browser got in with (D-177): a seat released while the phone was locked is
    // then a new arrival, and is let straight back in.
    const sentPassword = password || forThisRoom?.password;

    const account = useAccount.getState().account;
    connection.send({
      t: 'join',
      roomId,
      role,
      name: account?.name ?? '',
      pic: account?.pic ?? null,
      ...(sentPassword ? { password: sentPassword } : {}),
      ...(pin === undefined ? {} : { pin }),
      ...(forThisRoom?.token === undefined ? {} : { token: forThisRoom.token }),
    });
  },

  leave: () => {
    // Walking out gives the place up: the token goes. Coming back is a new arrival, but the
    // password this browser got in with is kept, so it is not asked again (D-177).
    const memory = joinMemory.lastJoin === null ? null : rememberedRoom(joinMemory.lastJoin.roomId);
    joinMemory.lastJoin = null;
    if (memory) {
      const { token: _flushed, ...rest } = memory;
      rememberGame({ ...rest, left: true });
    }
    connection.send({ t: 'leave' });
    set({ status: 'idle', room: null, role: null, seat: null, refusedBecause: null });
  },

  removeRoom: () => {
    joinMemory.lastJoin = null;
    connection.send({ t: 'remove_room' });
  },

  setReady: (ready) => {
    if (get().role === 'player') connection.send({ t: 'ready', ready });
  },

  updateProfile: (profile) => {
    if (get().room) connection.send({ t: 'profile', ...profile });
  },

  say: (text) => {
    if (text.trim() !== '') connection.send({ t: 'chat', text: text.trim() });
  },

  reportPreload: (progress) => {
    const { status, room } = get();
    if (!room) return;
    joinMemory.lastPreloadReport = { roomId: room.roomId, ...progress };
    if (status === 'in') connection.send({ t: 'preload_progress', ...progress });
  },
}));

followServer(useRoom);
reportPresence(useRoom);
