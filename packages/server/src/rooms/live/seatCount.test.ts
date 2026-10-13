import { describe, expect, it } from 'vitest';
import { playingRoom, useLiveServer } from './harness.ts';

useLiveServer();

describe('adding and removing seats in a running game', () => {
  it('sends out whoever sat in a removed seat, and tells the next one their new seat', async () => {
    const { host, picker, other } = await playingRoom();

    host.socket.send(JSON.stringify({ t: 'remove_seat', seat: 1 }));

    expect((await picker.next('kicked')).t).toBe('kicked');
    expect((await other.next('seat')).seat).toBe(1);
    const room = await host.next('room', (message) => message.room.seatCount === 2);
    expect(room.room.seats.map((seat) => seat.seat)).toEqual([1]);
    host.close();
    picker.close();
    other.close();
  });

  it('adds an empty seat at the end that anyone can take', async () => {
    const { host, picker, other } = await playingRoom();

    host.socket.send(JSON.stringify({ t: 'add_seat' }));

    const room = await host.next('room', (message) => message.room.seatCount === 4);
    expect(room.room.seats).toHaveLength(2);
    host.close();
    picker.close();
    other.close();
  });
});
