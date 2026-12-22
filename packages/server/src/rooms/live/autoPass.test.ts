import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { connect, openQuestion, playingRoom, TEST_RULES, useLiveServer } from './harness.ts';

useLiveServer();

/** The shortest think time a room may set: halfway is 2.5 seconds after the buzzers open. */
async function shortQuestion() {
  const players = await openQuestion({ rules: { ...TEST_RULES, thinkSeconds: 5 } });
  players.host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
  await players.host.next('room', (message) => message.room.game?.open?.race != null);
  return players;
}

const HALFWAY_MS = 2_500;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('a player away during a question', () => {
  beforeEach(() => {
    process.env.SVOYAK_PASS_GRACE_SECONDS = '0';
  });

  afterEach(() => {
    delete process.env.SVOYAK_PASS_GRACE_SECONDS;
    process.env.SVOYAK_AWAY_GRACE_SECONDS = '0';
  });

  it('passes on it for good once still gone at halfway, and the seat says so', async () => {
    const { host, picker, other } = await shortQuestion();

    other.socket.send(JSON.stringify({ t: 'presence', hidden: true }));
    const early = await host.next('room', (message) =>
      Boolean(message.room.seats.find((seat) => seat.seat === 2)?.hidden),
    );
    await pause(HALFWAY_MS);
    const view = await host.current('room', (message) =>
      (message.room.game?.open?.awayPassed ?? []).includes(2),
    );

    expect(early.room.game?.open?.awayPassed ?? []).toEqual([]);
    expect(view.room.game?.open?.passed).toEqual([]);
    expect(view.room.game?.open?.reveal).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('stays out of the question when back after the pass', async () => {
    const { host, picker, other } = await shortQuestion();
    other.socket.send(JSON.stringify({ t: 'presence', hidden: true }));
    await pause(HALFWAY_MS);
    await host.current('room', (message) =>
      (message.room.game?.open?.awayPassed ?? []).includes(2),
    );

    other.socket.send(JSON.stringify({ t: 'presence', hidden: false }));
    const view = await host.next('room', (message) =>
      message.room.seats.every((seat) => !seat.hidden),
    );

    expect(view.room.game?.open?.awayPassed).toEqual([2]);
    expect(view.room.game?.open?.backUntil?.[2]).toBeUndefined();
    host.close();
    picker.close();
    other.close();
  });

  it('holds the buzzer of a player back before halfway, as a return and not a false start', async () => {
    const { host, picker, other } = await shortQuestion();
    other.socket.send(JSON.stringify({ t: 'presence', hidden: true }));
    await host.next('room', (message) => message.room.seats.some((seat) => seat.hidden));

    other.socket.send(JSON.stringify({ t: 'presence', hidden: false }));
    const view = await host.next('room', (message) =>
      message.room.seats.every((seat) => !seat.hidden),
    );

    const open = view.room.game?.open;
    expect(open?.awayPassed ?? []).toEqual([]);
    expect(open?.falseStartUntil[2]).toBeGreaterThan(Date.now());
    expect(open?.backUntil?.[2]).toBe(open?.falseStartUntil[2]);
    host.close();
    picker.close();
    other.close();
  });

  it('holds the buzzer of a player whose phone dropped and joined again before halfway', async () => {
    // A dropped phone pauses the game only after a minute, as on a real server.
    process.env.SVOYAK_AWAY_GRACE_SECONDS = '60';
    const { room, host, picker, other } = await shortQuestion();
    const { token } = await other.current('joined');
    other.close();
    await host.next('room', (message) => message.room.seats.some((seat) => seat.away));

    const again = await connect();
    again.join(room.roomId, 'player', { token });
    const view = await host.next('room', (message) =>
      message.room.seats.every((seat) => !seat.away),
    );

    expect(view.room.game?.open?.backUntil?.[2]).toBeGreaterThan(Date.now());
    host.close();
    picker.close();
    again.close();
  });

  it('counts a quick look away for nothing', async () => {
    process.env.SVOYAK_PASS_GRACE_SECONDS = '5';
    const { host, picker, other } = await shortQuestion();
    other.socket.send(JSON.stringify({ t: 'presence', hidden: true }));
    await host.next('room', (message) => message.room.seats.some((seat) => seat.hidden));

    other.socket.send(JSON.stringify({ t: 'presence', hidden: false }));
    const view = await host.next('room', (message) =>
      message.room.seats.every((seat) => !seat.hidden),
    );

    expect(view.room.game?.open?.falseStartUntil[2]).toBeUndefined();
    expect(view.room.game?.open?.backUntil).toBeUndefined();
    host.close();
    picker.close();
    other.close();
  });

  it('ends the question when the last one in passes and the rest are gone', async () => {
    const { host, picker, other } = await shortQuestion();
    other.socket.send(JSON.stringify({ t: 'presence', hidden: true }));
    await pause(HALFWAY_MS);
    await host.current('room', (message) =>
      (message.room.game?.open?.awayPassed ?? []).includes(2),
    );

    picker.socket.send(JSON.stringify({ t: 'pass_question' }));
    const view = await host.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.game?.open?.passed).toEqual([1]);
    expect(view.room.game?.open?.awayPassed).toEqual([2]);
    host.close();
    picker.close();
    other.close();
  });

  it('passes nobody before the buzzers open', async () => {
    const { host, picker, other } = await openQuestion();

    other.socket.send(JSON.stringify({ t: 'presence', hidden: true }));
    await pause(300);
    other.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await host.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.game?.open?.awayPassed ?? []).toEqual([]);
    host.close();
    picker.close();
    other.close();
  });

  it('passes nobody while the game is paused', async () => {
    const { host, picker, other } = await shortQuestion();

    host.socket.send(JSON.stringify({ t: 'pause', paused: true }));
    await host.next('room', (message) => message.room.game?.pausedSince != null);
    other.socket.send(JSON.stringify({ t: 'presence', hidden: true }));
    await pause(HALFWAY_MS + 300);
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
