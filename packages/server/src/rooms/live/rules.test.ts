import { describe, expect, it } from 'vitest';
import { playingRoom, useLiveServer } from './harness.ts';

useLiveServer();

describe('changing a rule mid-game', () => {
  it("lets the host switch sound to the watchers' screens only, and back", async () => {
    const { host, picker, other } = await playingRoom();

    host.socket.send(JSON.stringify({ t: 'set_live_rules', rules: { watchersOnlySound: true } }));
    const on = await picker.next('room', (message) => message.room.rules.watchersOnlySound);
    host.socket.send(JSON.stringify({ t: 'set_live_rules', rules: { watchersOnlySound: false } }));
    const off = await picker.next(
      'room',
      (message) => message !== on && !message.room.rules.watchersOnlySound,
    );

    expect(on.room.rules).toMatchObject({ watchersOnlySound: true, thinkSeconds: 25 });
    expect(off.room.rules.watchersOnlySound).toBe(false);
    host.close();
    picker.close();
    other.close();
  });

  it('ignores a player asking to change it', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'set_live_rules', rules: { watchersOnlySound: true } }));
    picker.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.rules.watchersOnlySound).toBe(false);
    host.close();
    picker.close();
    other.close();
  });

  it('never reaches a rule that is only set before the start', async () => {
    const { host, picker, other } = await playingRoom();

    host.socket.send(JSON.stringify({ t: 'set_live_rules', rules: { penalty: false } }));
    host.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.rules.penalty).toBe(true);
    host.close();
    picker.close();
    other.close();
  });
});
