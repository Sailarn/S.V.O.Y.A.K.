import type { FeedEntry, RoomView, ServerMessage } from '@svoyak/protocol';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConnectionState } from '@/net/connectionState';

/** The connection as the room store hears it: whatever a test has the server say, and the
 *  connection's state as a test moves it. */
const server = vi.hoisted(() => ({
  messageListeners: [] as ((message: ServerMessage) => void)[],
  stateListeners: [] as ((state: ConnectionState) => void)[],
  sent: [] as unknown[],
}));

vi.mock('@/net/connection', () => ({
  connection: {
    onMessage: (listener: (message: ServerMessage) => void) => {
      server.messageListeners.push(listener);
      return () => undefined;
    },
    subscribe: (listener: (state: ConnectionState) => void) => {
      server.stateListeners.push(listener);
      return () => undefined;
    },
    send: (message: unknown) => server.sent.push(message),
    getState: () => ({ status: 'online', retryIn: 0, serverTime: 0, offsetMs: 0 }),
  },
  serverNow: () => Date.now(),
}));

const { useRoom } = await import('@/state/room');
const { joinMemory } = await import('@/state/joinMemory');

function says(message: ServerMessage): void {
  for (const listener of server.messageListeners) listener(message);
}

function connectionIs(status: ConnectionState['status']): void {
  for (const listener of server.stateListeners) {
    listener({ status, retryIn: 0, serverTime: 0, offsetMs: 0 });
  }
}

const line = (id: string): FeedEntry => ({ id, at: 1, kind: 'chat', who: 'Оксана', text: id });

/** A room as the server shows it, as much of it as the store looks at. */
function room(overrides: Partial<RoomView> = {}): RoomView {
  return {
    roomId: 'room-1',
    name: 'Гра',
    pin: '1234',
    feed: [],
    game: null,
    ...overrides,
  } as RoomView;
}

function joined(): void {
  says({
    t: 'joined',
    role: 'player',
    seat: 2,
    token: 'token-1',
    room: room({ feed: [line('a')] }),
  });
}

beforeEach(() => {
  server.sent = [];
  joinMemory.lastJoin = null;
  useRoom.setState({
    status: 'idle',
    room: null,
    role: null,
    seat: null,
    refusedBecause: null,
    removedRoomId: null,
    kickedFromRoomId: null,
  });
});

describe('the room store, following the server', () => {
  it('is in the room, in its seat, once the server lets it in', () => {
    joined();

    const state = useRoom.getState();
    expect(state.status).toBe('in');
    expect(state.role).toBe('player');
    expect(state.seat).toBe(2);
    expect(state.room?.roomId).toBe('room-1');
  });

  it("takes each update of its own room, the feed's new lines added to what it holds", () => {
    joined();

    says({ t: 'room', rev: 1, room: room({ name: 'Нова назва' }), feed: [line('b')] });

    const state = useRoom.getState();
    expect(state.room?.name).toBe('Нова назва');
    expect(state.room?.feed.map((entry) => entry.id)).toEqual(['a', 'b']);
  });

  it('applies a patch to the view it holds, the feed’s new lines added', () => {
    joined();

    says({ t: 'room_patch', base: 0, rev: 1, ops: [[['name'], 'Нова назва']], feed: [line('b')] });

    const state = useRoom.getState();
    expect(state.room?.name).toBe('Нова назва');
    expect(state.room?.feed.map((entry) => entry.id)).toEqual(['a', 'b']);
  });

  it('asks for the whole room when a patch is for a view it does not hold', () => {
    joined();

    says({ t: 'room_patch', base: 3, rev: 4, ops: [[['name'], 'Пропуск']], feed: [] });

    expect(useRoom.getState().room?.name).toBe('Гра');
    expect(server.sent).toContainEqual({ t: 'resync' });
  });

  it('ignores an update about another room', () => {
    joined();

    says({ t: 'room', rev: 1, room: room({ roomId: 'room-2', name: 'Чужа' }), feed: [] });

    expect(useRoom.getState().room?.name).toBe('Гра');
  });

  it('leaves a room the host closed, and says which one it was', () => {
    joined();

    says({ t: 'room_removed', roomId: 'room-1' });

    const state = useRoom.getState();
    expect(state.status).toBe('idle');
    expect(state.room).toBeNull();
    expect(state.removedRoomId).toBe('room-1');
  });

  it('stops trying to get back into a room it was sent out of', () => {
    joinMemory.lastJoin = { roomId: 'room-1', role: 'player' };
    joined();

    says({ t: 'kicked', roomId: 'room-1' });

    expect(useRoom.getState().kickedFromRoomId).toBe('room-1');
    expect(joinMemory.lastJoin).toBeNull();
  });

  it('says why the server would not let it in', () => {
    says({ t: 'join_refused', reason: 'room_full' });

    expect(useRoom.getState().status).toBe('refused');
    expect(useRoom.getState().refusedBecause).toBe('room_full');
  });

  it('is out of the room the moment the connection drops, and asks back in once it returns', () => {
    joinMemory.lastJoin = { roomId: 'room-1', role: 'player' };
    joined();

    connectionIs('offline');
    const whileOffline = useRoom.getState().status;
    connectionIs('online');

    expect(whileOffline).toBe('idle');
    expect(server.sent).toContainEqual(expect.objectContaining({ t: 'join', roomId: 'room-1' }));
  });

  it('asks nothing of a server it never asked to join', () => {
    connectionIs('online');

    expect(server.sent).toEqual([]);
  });
});
