import { describe, expect, it } from 'vitest';
import { connect, createRoom, fetchRoomList, useLiveServer } from './harness.ts';

useLiveServer();

async function hostAndPlayer(roomId: string, password?: string) {
  const extra = password === undefined ? {} : { password };
  const host = await connect();
  host.join(roomId, 'host', extra);
  await host.next('joined');
  const player = await connect();
  player.join(roomId, 'player', extra);
  await player.next('joined');
  return { host, player };
}

describe('the way into a room', () => {
  it('keeps a new room out of the game list unless it is made public', async () => {
    const hidden = await createRoom({ name: 'Приватна', listed: false });
    const shown = await createRoom({ name: 'Відкрита', listed: true });

    const { rooms } = await fetchRoomList();

    const ids = rooms.map((room) => room.roomId);
    expect(ids).toContain(shown.roomId);
    expect(ids).not.toContain(hidden.roomId);
  });

  it('lets the host change the password, the listing and the voice link mid-game', async () => {
    const room = await createRoom({ password: 'стара', listed: false });
    const { host, player } = await hostAndPlayer(room.roomId, 'стара');

    host.socket.send(
      JSON.stringify({
        t: 'set_access',
        password: 'нова',
        listed: true,
        voiceLink: 'https://discord.gg/abc',
      }),
    );

    const hostView = await host.next('room', (message) => message.room.listed);
    const playerView = await player.next('room', (message) => message.room.listed);
    expect(hostView.room.password).toBe('нова');
    expect(hostView.room.voiceLink).toBe('https://discord.gg/abc');
    expect(playerView.room.password).toBeUndefined();
    expect(playerView.room.voiceLink).toBe('https://discord.gg/abc');
    expect(playerView.room.feed.map((entry) => entry.event).slice(-3)).toEqual([
      'passwordChanged',
      'listedChanged',
      'voiceLinkChanged',
    ]);
    host.close();
    player.close();
  });

  it('turns away a voice link that is not https, and a player who asks to change any of it', async () => {
    const room = await createRoom({ listed: false });
    const { host, player } = await hostAndPlayer(room.roomId);

    host.socket.send(JSON.stringify({ t: 'set_access', voiceLink: 'javascript:alert(1)' }));
    player.socket.send(JSON.stringify({ t: 'set_access', listed: true }));
    host.socket.send(JSON.stringify({ t: 'chat', text: 'далі' }));

    const view = await host.next('room', (message) => message.room.feed.at(-1)?.kind === 'chat');
    expect(view.room.voiceLink).toBeNull();
    expect(view.room.listed).toBe(false);
    host.close();
    player.close();
  });
});
