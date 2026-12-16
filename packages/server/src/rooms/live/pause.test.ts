import { PICK_SECONDS } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { openQuestion, playingRoom, useLiveServer } from './harness.ts';

useLiveServer();

describe('pausing the game', () => {
  it('lets the host pause and resume, and the feed says so', async () => {
    const { host, picker, other } = await playingRoom();

    host.socket.send(JSON.stringify({ t: 'pause', paused: true }));
    const paused = await picker.next('room', (message) => message.room.game?.pausedSince != null);
    host.socket.send(JSON.stringify({ t: 'pause', paused: false }));
    const resumed = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.event === 'resumed'),
    );

    expect(paused.room.feed.at(-1)).toMatchObject({ kind: 'event', event: 'paused' });
    expect(resumed.room.game?.pausedSince).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('ignores a player asking to pause', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'pause', paused: true }));
    picker.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.game?.pausedSince).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it("freezes the players' moves", async () => {
    const { host, picker, other } = await openQuestion();
    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await picker.next('room', (message) => message.room.game?.open?.race != null);
    host.socket.send(JSON.stringify({ t: 'pause', paused: true }));
    await picker.next('room', (message) => message.room.game?.pausedSince != null);

    picker.socket.send(
      JSON.stringify({ t: 'buzz', at: armed.room.game?.open?.race?.openedAt ?? 0 }),
    );
    await new Promise((resolve) => setTimeout(resolve, 400));
    host.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.game?.open?.race?.winnerSeat).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it("holds the host's «Далі» back too: a pause means the game stands still", async () => {
    const { host, picker, other } = await openQuestion();
    host.socket.send(JSON.stringify({ t: 'pause', paused: true }));
    await picker.next('room', (message) => message.room.game?.pausedSince != null);

    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    host.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.game?.open?.race).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('lets the players play again once the host resumes', async () => {
    const { host, picker, other } = await openQuestion();
    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    host.socket.send(JSON.stringify({ t: 'pause', paused: true }));
    host.socket.send(JSON.stringify({ t: 'pause', paused: false }));
    const running = await picker.next(
      'room',
      (message) =>
        message.room.game?.open?.race != null &&
        message.room.feed.some((entry) => entry.event === 'resumed'),
    );

    picker.socket.send(
      JSON.stringify({ t: 'buzz', at: running.room.game?.open?.race?.openedAt ?? 0 }),
    );
    const view = await other.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );

    expect(view.room.game?.open?.race?.winnerSeat).toBe(1);
    host.close();
    picker.close();
    other.close();
  });
});

describe('a clock started during a pause', () => {
  it('runs its full length from the moment the game resumes, never longer', async () => {
    const { host, picker, other } = await playingRoom();
    host.socket.send(JSON.stringify({ t: 'pause', paused: true }));
    await picker.next('room', (message) => message.room.game?.pausedSince != null);
    await new Promise((resolve) => setTimeout(resolve, 400));
    // Handing the turn to pick over starts the picker's minute afresh, mid-pause.
    host.socket.send(JSON.stringify({ t: 'set_picker', seat: 2 }));
    await picker.next('room', (message) => message.room.game?.pickerSeat === 2);
    await new Promise((resolve) => setTimeout(resolve, 400));
    const resumedFrom = Date.now();
    host.socket.send(JSON.stringify({ t: 'pause', paused: false }));
    const resumed = await picker.next(
      'room',
      (message) => message.room.game?.pausedSince === null && message.room.game.pickerSeat === 2,
    );
    const resumedBy = Date.now();

    const deadline = resumed.room.game?.pickDeadline ?? 0;
    expect(deadline).toBeGreaterThanOrEqual(resumedFrom + PICK_SECONDS * 1000);
    expect(deadline).toBeLessThanOrEqual(resumedBy + PICK_SECONDS * 1000);
    host.close();
    picker.close();
    other.close();
  });
});
