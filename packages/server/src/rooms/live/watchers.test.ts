import { describe, expect, it } from 'vitest';
import { connect, createRoom, useLiveServer } from './harness.ts';

useLiveServer();

type Client = Awaited<ReturnType<typeof connect>>;

/** Whether «rooms changed» reaches this socket within `ms`. */
function hearsRoomsChanged(client: Client, ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), ms);
    client.socket.on('message', (raw: Buffer) => {
      if (String(raw).includes('"rooms_changed"')) {
        clearTimeout(timer);
        resolve(true);
      }
    });
  });
}

describe('watching the list of games', () => {
  it('hears when a game is opened, without asking again', async () => {
    const watcher = await connect();
    watcher.socket.send(JSON.stringify({ t: 'watch_rooms', on: true }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    const heard = hearsRoomsChanged(watcher, 3_000);

    await createRoom({ name: 'Нова гра' });

    expect(await heard).toBe(true);
    watcher.close();
  });

  it('hears nothing once it stops watching', async () => {
    const watcher = await connect();
    watcher.socket.send(JSON.stringify({ t: 'watch_rooms', on: true }));
    watcher.socket.send(JSON.stringify({ t: 'watch_rooms', on: false }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    const heard = hearsRoomsChanged(watcher, 1_500);

    await createRoom({ name: 'Ще одна' });

    expect(await heard).toBe(false);
    watcher.close();
  });
});
