import { describe, expect, it } from 'vitest';
import { playingRoom, useLiveServer } from './harness.ts';

useLiveServer();

describe('showing the game’s QR code to the table', () => {
  it('lets the host put it on every screen, and take it down', async () => {
    const { host, picker, other } = await playingRoom();

    host.socket.send(JSON.stringify({ t: 'show_share', shown: true }));
    const shown = await other.next('room', (message) => message.room.shareShown);
    host.socket.send(JSON.stringify({ t: 'show_share', shown: false }));
    const hidden = await other.next(
      'room',
      (message) => message !== shown && !message.room.shareShown,
    );

    expect(shown.room.shareShown).toBe(true);
    expect(hidden.room.shareShown).toBe(false);
    host.close();
    picker.close();
    other.close();
  });

  it('ignores a player asking for it', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'show_share', shown: true }));
    picker.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.shareShown).toBe(false);
    host.close();
    picker.close();
    other.close();
  });
});
