import { describe, expect, it } from 'vitest';
import { openQuestion, playingRoom, useLiveServer } from './harness.ts';

useLiveServer();

describe('moving people between seats', () => {
  it('swaps two players, keeping each score with its seat, and tells each their new seat', async () => {
    const { host, picker, other } = await playingRoom();
    host.socket.send(JSON.stringify({ t: 'set_score', seat: 1, score: 500 }));
    await picker.next('room', (message) => message.room.seats[0]?.score === 500);

    host.socket.send(JSON.stringify({ t: 'move_seat', from: 1, to: 2 }));
    const told = await picker.next('seat');
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.event === 'seatsChanged'),
    );

    expect(told.seat).toBe(2);
    expect((await other.next('seat')).seat).toBe(1);
    expect(view.room.seats.find((seat) => seat.seat === 1)).toMatchObject({ score: 500 });
    host.close();
    picker.close();
    other.close();
  });

  it('keeps a question under way, and the moved player plays from the new seat', async () => {
    const { host, picker, other } = await openQuestion();
    host.socket.send(JSON.stringify({ t: 'move_seat', from: 1, to: 3 }));
    await picker.next('seat');

    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await picker.next('room', (message) => message.room.game?.open?.race != null);
    picker.socket.send(
      JSON.stringify({ t: 'buzz', at: armed.room.game?.open?.race?.openedAt ?? 0 }),
    );
    const won = await other.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );

    expect(won.room.game?.open?.race?.winnerSeat).toBe(3);
    host.close();
    picker.close();
    other.close();
  });

  it('ignores a player moving people', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'move_seat', from: 2, to: 1 }));
    picker.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.feed.some((entry) => entry.event === 'seatsChanged')).toBe(false);
    host.close();
    picker.close();
    other.close();
  });
});
