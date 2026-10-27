import { PACKS_PATH, SERVICE_PATH, ServiceMode, ServiceStopper } from '@svoyak/protocol';
import { afterEach, describe, expect, it } from 'vitest';
import { setServiceMode } from '../../control/service.ts';
import { roomById } from '../store.ts';
import { base, connect, createRoom, packId, playingRoom, useLiveServer } from './harness.ts';

useLiveServer();

afterEach(() => setServiceMode(ServiceMode.open, ServiceStopper.owner));

describe('a server taking no new games', () => {
  it('says so, opens no room, and lets nobody new into a game', async () => {
    const room = await createRoom();
    setServiceMode(ServiceMode.noNewGames, ServiceStopper.owner);

    const state = await (await fetch(`${base}${SERVICE_PATH}`)).json();
    const opening = createRoom();
    const newcomer = await connect();
    newcomer.join(room.roomId, 'player');

    expect(state).toMatchObject({ mode: 'noNewGames', by: 'owner' });
    await expect(opening).rejects.toThrow();
    expect((await newcomer.next('join_refused')).reason).toBe('closed');
    newcomer.close();
  });

  it('tells every open screen at once, and a screen that connects later', async () => {
    const early = await connect();

    setServiceMode(ServiceMode.noNewGames, ServiceStopper.owner);
    const told = await early.next('service');
    const late = await connect();
    const toldLate = await late.next('service');

    expect(told.state.mode).toBe('noNewGames');
    expect(toldLate.state.mode).toBe('noNewGames');
    early.close();
    late.close();
  });

  it('lets the games already on play on', async () => {
    const { host, picker, other } = await playingRoom();

    setServiceMode(ServiceMode.noNewGames, ServiceStopper.owner);
    host.socket.send(JSON.stringify({ t: 'pause', paused: true }));
    const paused = await picker.next('room', (message) => message.room.game?.pausedSince != null);

    expect(paused.room.game?.pausedSince).not.toBeNull();
    for (const each of [host, picker, other]) each.close();
  });
});

describe('a paused server', () => {
  it('pauses every running game, holds the hosts back, and serves no media', async () => {
    const { room, host, picker, other } = await playingRoom();

    setServiceMode(ServiceMode.paused, ServiceStopper.owner);
    const held = await picker.next('room', (message) => message.room.game?.pausedSince != null);
    host.socket.send(JSON.stringify({ t: 'pause', paused: false }));
    // A round trip behind the resume: the server has read it by the time the answer comes.
    host.socket.send(JSON.stringify({ t: 'ping', at: Date.now() }));
    await host.next('pong');
    const media = await fetch(`${base}${PACKS_PATH}/${packId}/media/Images/a.png`);

    expect(held.room.feed.at(-1)?.event).toBe('serverPaused');
    expect(media.status).toBe(503);
    expect(roomById(room.roomId)?.game?.pausedSince).not.toBeNull();
    for (const each of [host, picker, other]) each.close();
  });
});
