import { describe, expect, it } from 'vitest';
import { connect, playingRoom, useLiveServer } from './harness.ts';

useLiveServer();

describe('the automatic pause', () => {
  it('pauses the game when a seated player drops off, and the feed says who', async () => {
    const { host, picker, other } = await playingRoom();

    other.close();
    const view = await picker.next('room', (message) => message.room.game?.pausedSince != null);

    expect(view.room.feed.at(-1)).toMatchObject({ kind: 'event', event: 'autoPaused' });
    expect(view.room.game?.pausedFor).toBe('Оксана');
    expect(view.room.game?.pickDeadline).not.toBeNull();
    host.close();
    picker.close();
  });

  it('gives a dropped player the grace to come back before pausing', async () => {
    process.env.SVOYAK_AWAY_GRACE_SECONDS = '0.3';
    const { room, host, picker, other } = await playingRoom();
    const { token } = await other.current('joined');

    other.close();
    // The drop has registered — the seat is greyed out — before they come back.
    await picker.next('room', (message) => message.room.seats.some((seat) => seat.away));
    const back = await connect();
    back.join(room.roomId, 'player', { token });
    await back.next('joined');
    await new Promise((resolve) => setTimeout(resolve, 500));
    picker.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.game?.pausedSince).toBeNull();
    process.env.SVOYAK_AWAY_GRACE_SECONDS = '0';
    host.close();
    picker.close();
    back.close();
  });

  it('pauses once the grace is up and the player is still gone', async () => {
    process.env.SVOYAK_AWAY_GRACE_SECONDS = '0.3';
    const { host, picker, other } = await playingRoom();

    other.close();
    const view = await picker.next('room', (message) => message.room.game?.pausedSince != null);

    expect(view.room.game?.pausedFor).toBe('Оксана');
    process.env.SVOYAK_AWAY_GRACE_SECONDS = '0';
    host.close();
    picker.close();
  });

  it('pauses for a player who dropped during a pause once the game runs again, and only once', async () => {
    const { host, picker, other } = await playingRoom();
    const pause = (paused: boolean) => host.socket.send(JSON.stringify({ t: 'pause', paused }));
    pause(true);
    await picker.next('room', (message) => message.room.game?.pausedSince != null);
    other.close();
    await picker.next('room', (message) => message.room.seats.some((seat) => seat.away));

    pause(false);
    await picker.next('room', (message) => message.room.game?.pausedSince === null);
    const paused = await picker.next('room', (message) => message.room.game?.pausedSince != null);
    pause(false);
    await picker.next('room', (message) => message.room.game?.pausedSince === null);
    await new Promise((resolve) => setTimeout(resolve, 200));
    picker.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const after = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(paused.room.game?.pausedFor).toBe('Оксана');
    expect(after.room.game?.pausedSince).toBeNull();
    host.close();
    picker.close();
  });

  it('pauses the game when a seated player leaves', async () => {
    const { host, picker, other } = await playingRoom();

    other.socket.send(JSON.stringify({ t: 'leave' }));
    const view = await picker.next('room', (message) => message.room.game?.pausedSince != null);

    expect(view.room.feed.at(-1)).toMatchObject({ event: 'autoPaused' });
    host.close();
    picker.close();
    other.close();
  });

  it('leaves the game running when a watcher goes', async () => {
    const { room, host, picker, other } = await playingRoom();
    const watcher = await connect();
    watcher.join(room.roomId, 'watcher');
    await watcher.next('joined');

    watcher.close();
    host.socket.send(JSON.stringify({ t: 'chat', text: 'still on' }));
    const view = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'still on'),
    );

    expect(view.room.game?.pausedSince).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('leaves the game running once the host has switched it off', async () => {
    const { host, picker, other } = await playingRoom();
    host.socket.send(JSON.stringify({ t: 'set_live_rules', rules: { autoPause: false } }));
    await picker.next('room', (message) => message.room.rules.autoPause === false);

    other.close();
    host.socket.send(JSON.stringify({ t: 'chat', text: 'after the drop' }));
    const view = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'after the drop'),
    );

    expect(view.room.game?.pausedSince).toBeNull();
    expect(view.room.feed.some((entry) => entry.event === 'autoPauseChanged')).toBe(true);
    host.close();
    picker.close();
  });

  it("is the host's own pause when the host pauses, with nobody named", async () => {
    const { host, picker, other } = await playingRoom();

    host.socket.send(JSON.stringify({ t: 'pause', paused: true }));
    const view = await picker.next('room', (message) => message.room.game?.pausedSince != null);

    expect(view.room.game?.pausedFor).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('pauses the game when the host drops off, even with the automatic pause off', async () => {
    const { host, picker, other } = await playingRoom();
    host.socket.send(JSON.stringify({ t: 'set_live_rules', rules: { autoPause: false } }));
    await picker.next('room', (message) => message.room.rules.autoPause === false);

    host.close();
    const view = await picker.next('room', (message) => message.room.game?.pausedSince != null);

    expect(view.room.feed.at(-1)).toMatchObject({ event: 'autoPaused' });
    picker.close();
    other.close();
  });
});
