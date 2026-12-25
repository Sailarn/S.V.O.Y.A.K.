import { describe, expect, it } from 'vitest';
import { connect, playingRoom, useLiveServer } from './harness.ts';
import { releaseAwayEverywhere } from './release.ts';

useLiveServer();

const PAST_THE_HOLD_MS = 10 * 60 * 1000;

/** What this player's device keeps to come back with. */
function tokenOf(player: Awaited<ReturnType<typeof connect>>): string {
  const joined = player.wire.find((message) => message.t === 'joined');
  if (joined?.t !== 'joined') throw new Error('never joined');
  return joined.token;
}

/** A game both of whose players dropped for so long that their seats were freed. */
async function bothFreed() {
  const { room, host, picker, other } = await playingRoom();
  host.socket.send(JSON.stringify({ t: 'set_score', seat: 1, score: 5000 }));
  host.socket.send(JSON.stringify({ t: 'set_score', seat: 2, score: 100 }));
  await host.next('room', (message) => message.room.seats.some((seat) => seat.score === 100));
  picker.close();
  other.close();
  await host.next('room', (message) => message.room.seats.every((seat) => seat.away));
  releaseAwayEverywhere(Date.now() + PAST_THE_HOLD_MS);
  const freed = await host.next('room', (message) => message.room.leftSeats.length === 2);
  return { room, host, secondToken: tokenOf(other), freed: freed.room };
}

describe('a seat left during a game', () => {
  it('is empty for the game and still shows who was there, with the score', async () => {
    const { host, freed } = await bothFreed();

    expect(freed.seats).toEqual([]);
    expect(freed.leftSeats).toMatchObject([
      { seat: 1, name: 'Оксана', score: 5000, away: true },
      { seat: 2, name: 'Оксана', score: 100, away: true },
    ]);
    host.close();
  });

  it('goes back to its own player, whoever returns first', async () => {
    const { room, host, secondToken } = await bothFreed();

    const second = await connect();
    second.join(room.roomId, 'player', { token: secondToken });
    const joined = await second.next('joined');

    expect(joined.seat).toBe(2);
    expect(joined.room.leftSeats.map((seat) => seat.seat)).toEqual([1]);
    host.close();
    second.close();
  });

  it('is found by the device under another name after leaving on purpose', async () => {
    const { room, host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'leave' }));
    other.socket.send(JSON.stringify({ t: 'leave' }));
    await host.next('room', (message) => message.room.leftSeats.length === 2);

    const back = await connect();
    back.join(room.roomId, 'player', { name: 'Інше ім’я', token: tokenOf(other) });
    const joined = await back.next('joined');

    expect(joined.seat).toBe(2);
    expect(joined.room.seats[0]?.boundName).not.toBeNull();
    host.close();
    back.close();
  });

  it('shows empty once the host sends its player out', async () => {
    const { host } = await bothFreed();

    host.socket.send(JSON.stringify({ t: 'kick', seat: 1 }));
    const view = await host.next('room', (message) => message.room.leftSeats.length === 1);

    expect(view.room.leftSeats[0]?.seat).toBe(2);
    host.close();
  });
});
