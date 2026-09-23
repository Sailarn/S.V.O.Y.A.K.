import { describe, expect, it } from 'vitest';
import { openQuestion, useLiveServer } from './harness.ts';

useLiveServer();

describe('the buzzer race', () => {
  it('broadcasts a real think deadline the instant the buzzers are armed', async () => {
    const { host, picker, other } = await openQuestion();

    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await picker.next(
      'room',
      (message) => message.room.game?.open != null && message.room.game.open.race !== null,
    );

    expect(armed.room.game?.open?.thinkDeadline).toEqual(expect.any(Number));
    expect(armed.room.game?.open?.thinkDeadline).toBeGreaterThan(Date.now());
    host.close();
    picker.close();
    other.close();
  });

  it('stays armed however long it takes a human to actually press', async () => {
    const { host, picker, other } = await openQuestion();

    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    await picker.next(
      'room',
      (message) => message.room.game?.open != null && message.room.game.open.race !== null,
    );
    // Longer than the ~250ms collection window, with nobody having buzzed yet — arming
    // must not carry its own timeout, or a real player's reaction time alone would find
    // the race already reset to unarmed by the time they actually pressed.
    await new Promise((resolve) => setTimeout(resolve, 300));
    picker.socket.send(JSON.stringify({ t: 'buzz', at: Date.now() }));

    const view = await picker.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );

    expect(view.room.game?.open?.race?.winnerSeat).toBe(1);
    expect(view.room.game?.open?.lockedOut).toEqual([]);
    host.close();
    picker.close();
    other.close();
  });

  it('arms the buzzers only for the host', async () => {
    const { host, picker, other } = await openQuestion();

    // An unauthorized arm leaves nothing to broadcast, so the only way to see it did
    // nothing is that a buzz sent right after still lands as a false start — which could
    // only happen if the race was never actually opened.
    other.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    other.socket.send(JSON.stringify({ t: 'buzz', at: Date.now() }));

    const view = await picker.next(
      'room',
      (message) => (message.room.game?.open?.lockedOut.length ?? 0) > 0,
    );

    expect(view.room.game?.open?.lockedOut).toEqual([2]);
    expect(view.room.game?.open?.race).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('resolves to whoever buzzed earliest, the same for everyone at the table', async () => {
    const { host, picker, other } = await openQuestion();

    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await picker.next(
      'room',
      (message) => message.room.game?.open != null && message.room.game.open.race !== null,
    );
    const openedAt = armed.room.game?.open?.race?.openedAt ?? 0;

    // The clamp bounds a claimed timestamp to [openedAt, whenever the server actually
    // received it] — so a claim of exactly `openedAt` always survives untouched, while one
    // far in the future always collapses to "now", which by the time it arrives is
    // necessarily later than `openedAt`. That makes the earlier of these two deterministic
    // regardless of real network or scheduling jitter between the two sends.
    other.socket.send(JSON.stringify({ t: 'buzz', at: openedAt }));
    picker.socket.send(JSON.stringify({ t: 'buzz', at: openedAt + 10_000 }));

    const resolved = await picker.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );

    expect(resolved.room.game?.open?.race?.winnerSeat).toBe(2);
    host.close();
    picker.close();
    other.close();
  });

  it('shuts a seat out with a false start, when the room plays with the penalty', async () => {
    const { host, picker, other } = await openQuestion();

    other.socket.send(JSON.stringify({ t: 'buzz', at: Date.now() }));

    const view = await picker.next(
      'room',
      (message) => (message.room.game?.open?.lockedOut.length ?? 0) > 0,
    );

    expect(view.room.game?.open?.lockedOut).toEqual([2]);
    host.close();
    picker.close();
    other.close();
  });

  it('does not lock anyone out when the room plays without the penalty', async () => {
    const { host, picker, other } = await openQuestion({
      rules: {
        thinkSeconds: 25,
        answerSeconds: 25,
        falseStart: false,
        penalty: true,
        automatic: false,
        watchersOnlySound: false,
      },
    });

    other.socket.send(JSON.stringify({ t: 'buzz', at: Date.now() }));
    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await picker.next(
      'room',
      (message) => message.room.game?.open != null && message.room.game.open.race !== null,
    );
    const openedAt = armed.room.game?.open?.race?.openedAt ?? 0;

    other.socket.send(JSON.stringify({ t: 'buzz', at: openedAt + 10 }));
    const resolved = await picker.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );

    expect(resolved.room.game?.open?.lockedOut).toEqual([]);
    expect(resolved.room.game?.open?.race?.winnerSeat).toBe(2);
    host.close();
    picker.close();
    other.close();
  });
});
