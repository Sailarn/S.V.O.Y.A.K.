import { describe, expect, it } from 'vitest';
import { playingRoom, useLiveServer } from './harness.ts';

useLiveServer();

describe('the picked cell announced first', () => {
  it('shows the theme and price until the host moves on to the question', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 1 }));
    const announced = await other.next('room', (message) => message.room.game?.open != null);
    host.socket.send(JSON.stringify({ t: 'show_question' }));
    const shown = await other.next(
      'room',
      (message) => message.room.game?.open?.announcing === false,
    );

    expect(announced.room.game?.open?.announcing).toBe(true);
    expect(shown.room.game?.open?.shownAt).toBeGreaterThanOrEqual(
      announced.room.game?.open?.shownAt ?? 0,
    );
    host.close();
    picker.close();
    other.close();
  });

  it('holds everything back meanwhile — no arming, and no false start', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 1 }));
    await other.next('room', (message) => message.room.game?.open != null);

    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    picker.socket.send(JSON.stringify({ t: 'buzz', at: Date.now() }));
    host.socket.send(JSON.stringify({ t: 'chat', text: 'still announced' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'still announced'),
    );

    expect(view.room.game?.open).toMatchObject({ announcing: true, race: null });
    expect(view.room.game?.open?.falseStartUntil).toEqual({});
    host.close();
    picker.close();
    other.close();
  });

  it('ignores a player asking to move on', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 1 }));
    await other.next('room', (message) => message.room.game?.open != null);

    picker.socket.send(JSON.stringify({ t: 'show_question' }));
    picker.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.game?.open?.announcing).toBe(true);
    host.close();
    picker.close();
    other.close();
  });
});

describe("a special question's own card", () => {
  it('comes after the theme and price, and waits for the host like it', async () => {
    const { host, picker, other } = await playingRoom();
    // Cinema's fourth cell is the sample pack's no-risk question.
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 3 }));
    await other.next('room', (message) => message.room.game?.open != null);

    host.socket.send(JSON.stringify({ t: 'show_question' }));
    const card = await other.next(
      'room',
      (message) => message.room.game?.open?.kindAnnounced === true,
    );
    host.socket.send(JSON.stringify({ t: 'show_question' }));
    const shown = await other.next(
      'room',
      (message) => message.room.game?.open?.announcing === false,
    );

    expect(card.room.game?.open?.announcing).toBe(true);
    expect(shown.room.game?.open?.kind).toBe('noRisk');
    host.close();
    picker.close();
    other.close();
  });

  it('is skipped by a plain question', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 0 }));
    await other.next('room', (message) => message.room.game?.open != null);

    host.socket.send(JSON.stringify({ t: 'show_question' }));
    const shown = await other.next(
      'room',
      (message) => message.room.game?.open?.announcing === false,
    );

    expect(shown.room.game?.open?.kindAnnounced).toBe(false);
    host.close();
    picker.close();
    other.close();
  });
});

describe('the host giving the turn to pick to someone else', () => {
  it('moves the turn, starts the clock over, and the feed says so', async () => {
    const { host, picker, other } = await playingRoom();

    host.socket.send(JSON.stringify({ t: 'set_picker', seat: 2 }));
    const view = await other.next('room', (message) => message.room.game?.pickerSeat === 2);

    expect(view.room.game?.pickDeadline).not.toBeNull();
    expect(view.room.feed.at(-1)).toMatchObject({ event: 'pickerChanged' });
    host.close();
    picker.close();
    other.close();
  });

  it('ignores a player asking for it', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'set_picker', seat: 2 }));
    picker.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.game?.pickerSeat).toBe(1);
    host.close();
    picker.close();
    other.close();
  });
});
