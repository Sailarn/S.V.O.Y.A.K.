import { describe, expect, it } from 'vitest';
import { playingRoom, useLiveServer } from './harness.ts';

useLiveServer();

function progress(roundIndex: number, percent: number, failed = 0): string {
  return JSON.stringify({ t: 'preload_progress', roundIndex, percent, failed });
}

describe("a screen's preload progress", () => {
  it('shows the table how far a seat has loaded, without a room update', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(progress(0, 40));
    const seen = await other.next('seat_preload');

    expect(seen).toEqual({ t: 'seat_preload', seat: 1, roundIndex: 0, percent: 40 });
    host.close();
    picker.close();
    other.close();
  });

  it('says in the feed, once, when a screen has loaded the round and what failed', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(progress(0, 100, 2));
    picker.socket.send(progress(0, 100, 0));
    // The marker goes on the picker's own connection: one connection keeps its order, two
    // do not, and a marker from another socket could overtake the progress under load.
    picker.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    const lines = view.room.feed.filter((entry) => entry.event === 'preloaded');
    expect(lines).toHaveLength(1);
    expect(lines[0]?.detail).toEqual({ kind: 'preload', round: 1, failed: 2 });
    host.close();
    picker.close();
    other.close();
  });

  it('ignores progress on a round that is not the one being played', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(progress(1, 100));
    picker.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.feed.some((entry) => entry.event === 'preloaded')).toBe(false);
    expect(other.wire.some((message) => message.t === 'seat_preload')).toBe(false);
    host.close();
    picker.close();
    other.close();
  });
});
