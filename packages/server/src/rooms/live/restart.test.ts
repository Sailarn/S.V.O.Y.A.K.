import type { RoomView } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { playingRoom, useLiveServer } from './harness.ts';

useLiveServer();

// The lobby from before the start is in the inbox too: only the view the restart made counts.
const restarted = (message: { room: RoomView }) =>
  message.room.feed.some((entry) => entry.event === 'restarted');

describe('starting the game over', () => {
  it('takes the room back to its lobby with the same rules and seats, the chat kept', async () => {
    const { host, picker, other } = await playingRoom();
    host.socket.send(JSON.stringify({ t: 'set_live_rules', rules: { autoPause: false } }));
    host.socket.send(JSON.stringify({ t: 'set_score', seat: 1, score: 1200 }));
    host.socket.send(JSON.stringify({ t: 'chat', text: 'до рестарту' }));
    await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'до рестарту'),
    );

    host.socket.send(JSON.stringify({ t: 'restart' }));
    const view = await other.next('room', restarted);

    expect(view.room.game).toBeNull();
    expect(view.room.rules.autoPause).toBe(false);
    expect(view.room.seats.map((seat) => seat.score)).toEqual([0, 0]);
    expect(view.room.seats.map((seat) => seat.boundName)).toEqual([null, null]);
    expect(view.room.feed.some((entry) => entry.text === 'до рестарту')).toBe(true);
    expect(view.room.feed.at(-1)?.event).toBe('restarted');
    host.close();
    picker.close();
    other.close();
  });

  it('lets the host start again from there', async () => {
    const { host, picker, other } = await playingRoom();
    host.socket.send(JSON.stringify({ t: 'restart' }));
    await other.next('room', restarted);

    host.socket.send(JSON.stringify({ t: 'start' }));
    const view = await other.next(
      'room',
      (message) => restarted(message) && message.room.game !== null,
    );

    expect(view.room.phase).toBe('playing');
    host.close();
    picker.close();
    other.close();
  });

  it('ignores a player asking for it', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'restart' }));
    picker.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.phase).toBe('playing');
    host.close();
    picker.close();
    other.close();
  });
});
