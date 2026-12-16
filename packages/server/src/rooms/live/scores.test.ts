import { describe, expect, it } from 'vitest';
import { playingRoom, useLiveServer } from './harness.ts';

useLiveServer();

describe("correcting a seat's score", () => {
  it('lets the host type a score over, and tells the table', async () => {
    const { host, picker, other } = await playingRoom();

    host.socket.send(JSON.stringify({ t: 'set_score', seat: 2, score: 1200 }));
    const view = await picker.next(
      'room',
      (message) => message.room.seats.find((seat) => seat.seat === 2)?.score === 1200,
    );

    expect(view.room.feed.at(-1)).toMatchObject({
      event: 'scoreChanged',
      detail: { kind: 'score', from: 0, to: 1200 },
    });
    host.close();
    picker.close();
    other.close();
  });

  it('ignores a player changing a score', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'set_score', seat: 1, score: 5000 }));
    picker.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(0);
    host.close();
    picker.close();
    other.close();
  });
});
