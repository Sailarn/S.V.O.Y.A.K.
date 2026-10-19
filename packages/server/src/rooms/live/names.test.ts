import { describe, expect, it } from 'vitest';
import { connect, playingRoom, useLiveServer } from './harness.ts';

useLiveServer();

describe('a name changed during the game', () => {
  it("shows on the player's seat beside the name it began with", async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'profile', name: 'Котик', pic: null }));
    const view = await host.next('room', (message) =>
      message.room.seats.some((seat) => seat.name === 'Котик'),
    );

    expect(view.room.seats.find((seat) => seat.name === 'Котик')?.boundName).toBe('Оксана');
    host.close();
    picker.close();
    other.close();
  });

  it("is the seat's own name once the host accepts it, and the feed says so", async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'profile', name: 'Котик', pic: null }));
    const renamed = await host.next('room', (message) =>
      message.room.seats.some((seat) => seat.name === 'Котик'),
    );
    const seat = renamed.room.seats.find((each) => each.name === 'Котик')?.seat;

    host.socket.send(JSON.stringify({ t: 'accept_name', seat }));
    const view = await host.next('room', (message) =>
      message.room.seats.some((each) => each.name === 'Котик' && each.boundName === null),
    );

    expect(view.room.feed).toContainEqual(
      expect.objectContaining({
        event: 'nameAccepted',
        detail: { kind: 'renamed', seat, from: 'Оксана', to: 'Котик' },
      }),
    );
    host.close();
    picker.close();
    other.close();
  });

  it('is accepted by the host alone', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'profile', name: 'Котик', pic: null }));
    const renamed = await host.next('room', (message) =>
      message.room.seats.some((seat) => seat.name === 'Котик'),
    );
    const seat = renamed.room.seats.find((each) => each.name === 'Котик')?.seat;

    picker.socket.send(JSON.stringify({ t: 'accept_name', seat }));
    picker.socket.send(JSON.stringify({ t: 'chat', text: 'потім' }));
    const view = await host.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'потім'),
    );

    expect(view.room.seats.find((each) => each.name === 'Котик')?.boundName).toBe('Оксана');
    host.close();
    picker.close();
    other.close();
  });

  it('shows beside the name of a player who sat down after the game began', async () => {
    const { room, host, picker, other } = await playingRoom({ players: 3 });
    const late = await connect();
    late.join(room.roomId, 'player', { name: 'Пізній' });
    await host.next('room', (message) => message.room.seats.some((seat) => seat.name === 'Пізній'));

    late.socket.send(JSON.stringify({ t: 'profile', name: 'Котик', pic: null }));
    const view = await host.next('room', (message) =>
      message.room.seats.some((seat) => seat.name === 'Котик'),
    );

    expect(view.room.seats.find((seat) => seat.name === 'Котик')?.boundName).toBe('Пізній');
    host.close();
    picker.close();
    other.close();
    late.close();
  });
});
