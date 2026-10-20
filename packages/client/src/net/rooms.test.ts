import { DEFAULT_SOUND_MAP } from '@svoyak/protocol';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoom } from './rooms.ts';
import { ServerBusy } from './serverBusy.ts';

const REQUEST = {
  name: 'Гра у четвер',
  packId: 'a'.repeat(64),
  players: 3,
  rules: {
    thinkSeconds: 25,
    answerSeconds: 25,
    falseStart: true,
    falseStartSeconds: 3,
    penalty: true,
    automatic: false,
    watchersOnlySound: false,
    finalForEveryone: false,
    autoPause: true,
    soundMap: DEFAULT_SOUND_MAP,
  },
};

function answering(status: number): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ error: 'nope' }), { status })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createRoom', () => {
  it('says the server is busy when it has too many from this address', async () => {
    answering(429);

    await expect(createRoom(REQUEST)).rejects.toBeInstanceOf(ServerBusy);
  });

  it('says the server is busy when it is full', async () => {
    answering(503);

    await expect(createRoom(REQUEST)).rejects.toBeInstanceOf(ServerBusy);
  });

  it('fails plainly for anything else', async () => {
    answering(404);

    await expect(createRoom(REQUEST)).rejects.not.toBeInstanceOf(ServerBusy);
  });
});
