import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { dataDir } from '../../storage/paths.ts';
import { connect, createRoom, playingRoom, useLiveServer } from './harness.ts';
import { releaseAwayEverywhere } from './release.ts';

useLiveServer();

afterEach(() => {
  delete process.env.SVOYAK_SEAT_HOLD_SECONDS;
});

describe('a place held for someone who dropped', () => {
  it('is freed once its time is up, its score staying with the seat', async () => {
    process.env.SVOYAK_SEAT_HOLD_SECONDS = '0';
    const { room, host, picker, other } = await playingRoom();
    host.socket.send(JSON.stringify({ t: 'set_score', seat: 2, score: 700 }));
    await picker.next('room', (message) => message.room.seats.some((seat) => seat.score === 700));

    other.close();
    await picker.next('room', (message) => message.room.seats.some((seat) => seat.away));
    releaseAwayEverywhere(Date.now() + 1);
    // Only one seat was also true before the second player came in: wait for the release.
    const freed = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.event === 'seatReleased'),
    );
    const back = await connect();
    back.join(room.roomId, 'player');
    const { seat, room: rejoined } = await back.next('joined');

    expect(freed.room.seats).toHaveLength(1);
    expect(seat).toBe(2);
    expect(rejoined.seats.find((entry) => entry.seat === 2)?.score).toBe(700);
    host.close();
    picker.close();
    back.close();
  });

  it('is kept while its time is not up', async () => {
    const { host, picker, other } = await playingRoom();

    other.close();
    await picker.next('room', (message) => message.room.seats.some((seat) => seat.away));
    releaseAwayEverywhere(Date.now());
    host.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.seats).toHaveLength(2);
    host.close();
    picker.close();
  });
});

describe('a full room with an away seat', () => {
  it('gives the empty seat to whoever comes, and the feed says so', async () => {
    const room = await createRoom({ players: 2 });
    const first = await connect();
    first.join(room.roomId, 'player');
    await first.next('joined');
    const second = await connect();
    second.join(room.roomId, 'player');
    await second.next('joined');
    second.close();
    await new Promise((resolve) => setTimeout(resolve, 100));

    const third = await connect();
    third.join(room.roomId, 'player', { name: 'Тарас' });
    const joined = await third.next('joined');

    expect(joined.seat).toBe(2);
    expect(joined.room.feed.some((entry) => entry.event === 'seatTaken')).toBe(true);
    first.close();
    third.close();
  });

  it('turns a player away when everyone seated is here, and logs it', async () => {
    const room = await createRoom({ players: 2 });
    const first = await connect();
    first.join(room.roomId, 'player');
    await first.next('joined');
    const second = await connect();
    second.join(room.roomId, 'player');
    await second.next('joined');

    const third = await connect();
    third.join(room.roomId, 'player');
    const refused = await third.next('join_refused');

    expect(refused.reason).toBe('room_full');
    await new Promise((resolve) => setTimeout(resolve, 50));
    const log = readFileSync(join(dataDir(), 'logs', 'joins.log'), 'utf8');
    expect(log).toContain(`"roomId":"${room.roomId}"`);
    expect(log).toContain('"reason":"room_full"');
    first.close();
    second.close();
    third.close();
  });
});
