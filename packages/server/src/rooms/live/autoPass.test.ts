import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openQuestion, playingRoom, useLiveServer } from './harness.ts';

useLiveServer();

describe('a player who is not in the game', () => {
  beforeEach(() => {
    process.env.SVOYAK_PASS_GRACE_SECONDS = '0';
  });

  afterEach(() => {
    delete process.env.SVOYAK_PASS_GRACE_SECONDS;
  });

  it('passes for now on the open question once their app goes to the background, and the seat says so', async () => {
    const { host, picker, other } = await openQuestion();

    other.socket.send(JSON.stringify({ t: 'presence', hidden: true }));
    const view = await host.next('room', (message) =>
      (message.room.game?.open?.awayPassed ?? []).includes(2),
    );

    expect(view.room.seats.find((seat) => seat.seat === 2)?.hidden).toBe(true);
    expect(view.room.game?.open?.passed).toEqual([]);
    expect(view.room.game?.open?.reveal).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('ends the question when the last one in passes and the rest are gone', async () => {
    const { host, picker, other } = await openQuestion();

    other.socket.send(JSON.stringify({ t: 'presence', hidden: true }));
    await host.next('room', (message) => (message.room.game?.open?.awayPassed ?? []).includes(2));
    picker.socket.send(JSON.stringify({ t: 'pass_question' }));
    const view = await host.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.game?.open?.passed).toEqual([1]);
    expect(view.room.game?.open?.awayPassed).toEqual([2]);
    host.close();
    picker.close();
    other.close();
  });

  it('lifts the pass of a player back while the question is open, their button held as a false start holds it', async () => {
    const { host, picker, other } = await openQuestion();
    other.socket.send(JSON.stringify({ t: 'presence', hidden: true }));
    await host.next('room', (message) => (message.room.game?.open?.awayPassed ?? []).includes(2));

    other.socket.send(JSON.stringify({ t: 'presence', hidden: false }));
    const view = await host.next('room', (message) =>
      message.room.seats.every((seat) => !seat.hidden),
    );

    expect(view.room.game?.open?.awayPassed).toEqual([]);
    expect(view.room.game?.open?.falseStartUntil[2]).toBeGreaterThan(Date.now());
    host.close();
    picker.close();
    other.close();
  });

  it('passes nobody while the game is paused', async () => {
    const { host, picker, other } = await openQuestion();

    host.socket.send(JSON.stringify({ t: 'pause', paused: true }));
    await host.next('room', (message) => message.room.game?.pausedSince != null);
    other.socket.send(JSON.stringify({ t: 'presence', hidden: true }));
    await new Promise((resolve) => setTimeout(resolve, 100));
    other.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await host.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.game?.open?.awayPassed ?? []).toEqual([]);
    host.close();
    picker.close();
    other.close();
  });

  it('passes nobody between questions, and is back in the game when the app is', async () => {
    const { host, picker, other } = await playingRoom();

    other.socket.send(JSON.stringify({ t: 'presence', hidden: true }));
    await host.next('room', (message) => message.room.seats.some((seat) => seat.hidden));
    other.socket.send(JSON.stringify({ t: 'presence', hidden: false }));
    const view = await host.next('room', (message) =>
      message.room.seats.every((seat) => !seat.hidden),
    );

    expect(view.room.game?.open).toBeNull();
    host.close();
    picker.close();
    other.close();
  });
});
