import { describe, expect, it } from 'vitest';
import { connect, createRoom, useLiveServer } from './harness.ts';

useLiveServer();

describe('joining', () => {
  it('asks even the person who set the password for it', async () => {
    const room = await createRoom({ password: 'secret' });
    const creator = await connect();

    creator.join(room.roomId, 'host');
    expect((await creator.next('join_refused')).reason).toBe('wrong_password');

    const withPassword = await connect();
    withPassword.join(room.roomId, 'host', { password: 'secret' });
    const joined = await withPassword.next('joined');

    expect(joined.role).toBe('host');
    expect(joined.seat).toBeNull();
    creator.close();
    withPassword.close();
  });

  it('gives a player a seat and tells everyone else', async () => {
    const room = await createRoom();
    const host = await connect();
    host.join(room.roomId, 'host');
    await host.next('joined');

    const player = await connect();
    player.join(room.roomId, 'player');
    const joined = await player.next('joined');
    const seenByHost = await host.next('room', (message) => message.room.seats.length === 1);

    expect(joined.seat).toBe(1);
    expect(seenByHost.room.seats[0]).toMatchObject({ seat: 1, name: 'Оксана' });
    host.close();
    player.close();
  });

  it('lets a player in on the code alone, password or not', async () => {
    const room = await createRoom({ password: 'secret' });
    const client = await connect();

    client.join(room.roomId, 'player', { pin: room.pin });

    expect((await client.next('joined')).seat).toBe(1);
    client.close();
  });

  it('still asks the password of someone who knows the code but wants to host', async () => {
    const room = await createRoom({ password: 'secret' });
    const client = await connect();

    client.join(room.roomId, 'host', { pin: room.pin });

    expect((await client.next('join_refused')).reason).toBe('wrong_password');
    client.close();
  });

  it('says the role is taken, not that the password is wrong', async () => {
    const room = await createRoom({ password: 'secret' });
    const host = await connect();
    host.join(room.roomId, 'host', { password: 'secret' });
    await host.next('joined');

    const other = await connect();
    other.join(room.roomId, 'host', { password: 'secret' });

    expect((await other.next('join_refused')).reason).toBe('role_taken');
    host.close();
    other.close();
  });

  it('asks for the password when a player reaches for the host role', async () => {
    const room = await createRoom({ password: 'secret' });
    const player = await connect();
    player.join(room.roomId, 'player', { pin: room.pin });
    const seated = await player.next('joined');

    // The code let them into a seat; it does not make them the host.
    player.join(room.roomId, 'host', { token: seated.token });

    expect((await player.next('join_refused')).reason).toBe('wrong_password');
    player.close();
  });

  it('turns away a wrong password', async () => {
    const room = await createRoom({ password: 'secret' });
    const client = await connect();

    client.join(room.roomId, 'player', { password: 'nope' });

    expect((await client.next('join_refused')).reason).toBe('wrong_password');
    client.close();
  });

  it('turns away a player when every seat is taken', async () => {
    const room = await createRoom({ players: 2 });
    const seated = await Promise.all([connect(), connect()]);
    for (const client of seated) {
      client.join(room.roomId, 'player');
      await client.next('joined');
    }

    const late = await connect();
    late.join(room.roomId, 'player');

    expect((await late.next('join_refused')).reason).toBe('room_full');
    for (const client of [...seated, late]) client.close();
  });

  it('puts a returning player back in their own seat', async () => {
    const room = await createRoom();
    const first = await connect();
    first.join(room.roomId, 'player');
    const joined = await first.next('joined');
    first.close();

    const again = await connect();
    again.join(room.roomId, 'player', { token: joined.token });
    const back = await again.next('joined');

    expect(back.seat).toBe(joined.seat);
    again.close();
  });

  it('frees the host slot when the host leaves', async () => {
    const room = await createRoom();
    const host = await connect();
    host.join(room.roomId, 'host');
    await host.next('joined');
    host.close();
    await new Promise((resolve) => setTimeout(resolve, 50));

    const other = await connect();
    other.join(room.roomId, 'host');
    const joined = await other.next('joined');

    expect(joined.role).toBe('host');
    other.close();
  });

  it('says plainly when there is no such room', async () => {
    const client = await connect();

    client.join('nope', 'player');

    expect((await client.next('join_refused')).reason).toBe('no_such_room');
    client.close();
  });
});

describe('coming back', () => {
  it('lets a locked phone back into its own seat without the password', async () => {
    const room = await createRoom({ name: 'Телефон заснув', password: 'secret' });
    const first = await connect();
    first.join(room.roomId, 'player', { password: 'secret' });
    const joined = await first.next('joined');
    first.close();

    // The tab was thrown away while the phone was locked, so the browser comes back with
    // nothing but what it wrote down: the room, the role and the token.
    const again = await connect();
    again.join(room.roomId, 'player', { token: joined.token });
    const back = await again.next('joined');

    expect(back.seat).toBe(joined.seat);
    again.close();
  });

  it('takes the same join twice on one connection as one person, in the same seat', async () => {
    const room = await createRoom({ name: 'Двічі', password: 'secret' });
    const phone = await connect();
    phone.join(room.roomId, 'player', { password: 'secret' });
    const joined = await phone.next('joined');

    phone.join(room.roomId, 'player', { token: joined.token });
    const again = await phone.next('joined', (message) => message !== joined);

    expect(again.seat).toBe(joined.seat);
    expect(again.token).toBe(joined.token);
    expect(again.room.seats).toHaveLength(1);
    phone.close();
  });

  it('takes a backlog of joins with a released seat’s token as one arrival, one line', async () => {
    const room = await createRoom({ name: 'Черга' });
    const phone = await connect();
    const stale = '00000000-0000-4000-8000-000000000000';
    phone.join(room.roomId, 'player', { token: stale });
    const joined = await phone.next('joined');

    for (let repeat = 0; repeat < 5; repeat += 1) {
      phone.join(room.roomId, 'player', { token: stale });
    }
    const last = await phone.next('joined', (message) => message !== joined);
    await new Promise((resolve) => setTimeout(resolve, 60));

    const lines = last.room.feed.filter(
      (entry) => entry.kind === 'event' && entry.event === 'joined',
    );
    expect(lines).toHaveLength(1);
    expect(last.token).toBe(joined.token);
    expect(last.room.seats).toHaveLength(1);
    phone.close();
  });

  it('still asks the password of somebody who gave their place up', async () => {
    const room = await createRoom({ name: 'Вийшов назовсім', password: 'secret' });
    const player = await connect();
    player.join(room.roomId, 'player', { password: 'secret' });
    const joined = await player.next('joined');

    player.socket.send(JSON.stringify({ t: 'leave' }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    const again = await connect();
    again.join(room.roomId, 'player', { token: joined.token });

    expect((await again.next('join_refused')).reason).toBe('wrong_password');
    player.close();
    again.close();
  });

  it('asks the password of a token that wants a different role', async () => {
    const room = await createRoom({ name: 'Інша роль', password: 'secret' });
    const player = await connect();
    player.join(room.roomId, 'player', { password: 'secret' });
    const joined = await player.next('joined');

    const other = await connect();
    other.join(room.roomId, 'host', { token: joined.token });

    expect((await other.next('join_refused')).reason).toBe('wrong_password');
    player.close();
    other.close();
  });
});

describe('a host who dropped', () => {
  it('walks back into an empty chair with nothing but the token', async () => {
    const room = await createRoom({ name: 'Ведучий заснув', password: 'secret' });
    const first = await connect();
    first.join(room.roomId, 'host', { password: 'secret' });
    const joined = await first.next('joined');
    first.close();

    const again = await connect();
    again.join(room.roomId, 'host', { token: joined.token });

    expect((await again.next('joined')).role).toBe('host');
    again.close();
  });

  it('frees the chair while away, and is refused once somebody takes it', async () => {
    const room = await createRoom({ name: 'Чужий ведучий' });
    const first = await connect();
    first.join(room.roomId, 'host');
    const joined = await first.next('joined');
    first.close();
    await new Promise((resolve) => setTimeout(resolve, 30));

    const other = await connect();
    other.join(room.roomId, 'host');
    await other.next('joined');
    const again = await connect();
    again.join(room.roomId, 'host', { token: joined.token });

    expect((await again.next('join_refused')).reason).toBe('role_taken');
    other.close();
    again.close();
  });
});
