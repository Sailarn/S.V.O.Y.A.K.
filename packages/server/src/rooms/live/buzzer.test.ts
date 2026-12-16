import { DEFAULT_SOUND_MAP } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { toLastStep } from '../game/fixture.ts';
import { armBuzzers } from '../game/race.ts';
import { roomById } from '../store.ts';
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

  it('takes buzzes on a race armed before the server restarted', async () => {
    const { room, host, picker, other } = await openQuestion();
    // As a restart leaves it: the saved game armed, nothing collected in memory for it.
    const game = roomById(room.roomId)?.game;
    if (!game) throw new Error('no game');
    toLastStep(game);
    armBuzzers(game, 25);

    picker.socket.send(JSON.stringify({ t: 'buzz', at: Date.now() }));
    const view = await picker.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );

    expect(view.room.game?.open?.race?.winnerSeat).toBe(1);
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
      (message) => message.room.game?.open?.falseStartUntil[2] != null,
    );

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

  it("locks an early press's button for a moment, never out of the question", async () => {
    const { host, picker, other } = await openQuestion({
      rules: {
        thinkSeconds: 25,
        answerSeconds: 25,
        falseStart: true,
        falseStartSeconds: 1,
        penalty: true,
        automatic: false,
        watchersOnlySound: false,
        finalForEveryone: false,
        autoPause: true,
        soundMap: DEFAULT_SOUND_MAP,
      },
    });

    other.socket.send(JSON.stringify({ t: 'buzz', at: Date.now() }));
    const locked = await picker.next(
      'room',
      (message) => message.room.game?.open?.falseStartUntil[2] != null,
    );
    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await picker.next('room', (message) => message.room.game?.open?.race != null);
    // Still inside the lock: this press is dropped.
    other.socket.send(JSON.stringify({ t: 'buzz', at: Date.now() }));
    await new Promise((resolve) => setTimeout(resolve, 1_100));
    other.socket.send(
      JSON.stringify({ t: 'buzz', at: armed.room.game?.open?.race?.openedAt ?? 0 }),
    );
    const won = await picker.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );

    expect(locked.room.game?.open?.lockedOut).toEqual([]);
    expect(won.room.game?.open?.race?.winnerSeat).toBe(2);
    host.close();
    picker.close();
    other.close();
  });

  it('does not lock anyone when the room plays without false starts', async () => {
    const { host, picker, other } = await openQuestion({
      rules: {
        thinkSeconds: 25,
        answerSeconds: 25,
        falseStart: false,
        falseStartSeconds: 3,
        penalty: true,
        automatic: false,
        watchersOnlySound: false,
        finalForEveryone: false,
        autoPause: true,
        soundMap: DEFAULT_SOUND_MAP,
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

describe('passing on a question', () => {
  it('ends it with nobody scoring once every seated player has passed', async () => {
    const { host, picker, other } = await openQuestion();

    picker.socket.send(JSON.stringify({ t: 'pass_question' }));
    other.socket.send(JSON.stringify({ t: 'pass_question' }));
    const view = await host.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.game?.open?.passed).toEqual([1, 2]);
    expect(view.room.seats.every((seat) => seat.score === 0)).toBe(true);
    expect(view.room.game?.pickerSeat).toBe(1);
    host.close();
    picker.close();
    other.close();
  });

  it('ignores a press from a seat that passed: the race stays open for the others', async () => {
    const { host, picker, other } = await openQuestion();
    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    picker.socket.send(JSON.stringify({ t: 'pass_question' }));
    await other.next('room', (message) => message.room.game?.open?.passed.includes(1) === true);

    picker.socket.send(JSON.stringify({ t: 'buzz', at: Date.now() }));
    // Past the collection window a counted press would have opened.
    await new Promise((resolve) => setTimeout(resolve, 300));
    picker.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.game?.open?.race).not.toBeNull();
    expect(view.room.game?.open?.race?.winnerSeat).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('ignores a watcher or the host passing', async () => {
    const { host, picker, other } = await openQuestion();

    host.socket.send(JSON.stringify({ t: 'pass_question' }));
    host.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.game?.open?.passed).toEqual([]);
    host.close();
    picker.close();
    other.close();
  });
});
