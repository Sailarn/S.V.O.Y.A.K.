import { PICK_SECONDS } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { playingRoom, showPicked, useLiveServer } from './harness.ts';

useLiveServer();

describe("the picker's clock", () => {
  it('runs while the board waits on the picker', async () => {
    const before = Date.now();
    const { host, picker, other } = await playingRoom();

    const view = await picker.current('room', (message) => message.room.game?.pickDeadline != null);

    expect(view.room.game?.pickDeadline).toBeGreaterThanOrEqual(before + PICK_SECONDS * 1000);
    host.close();
    picker.close();
    other.close();
  });

  it('stops once a question is picked', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 0 }));

    await showPicked(host, { themeIndex: 0, questionIndex: 0 });
    const view = await other.next(
      'room',
      (message) => message.room.game != null && message.room.game.open !== null,
    );

    expect(view.room.game?.pickDeadline).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('does not run on a final, which is struck rather than picked', async () => {
    const { host, picker, other } = await playingRoom();

    host.socket.send(JSON.stringify({ t: 'jump_to_round', roundIndex: 1 }));
    const view = await other.next('room', (message) => message.room.game?.roundIndex === 1);

    expect(view.room.game?.pickDeadline).toBeNull();
    host.close();
    picker.close();
    other.close();
  });
});
