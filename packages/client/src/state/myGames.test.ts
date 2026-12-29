import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lookUpGame } from '@/state/myGames.ts';
import { MY_GAMES_KEY, myGamesWith, type RoomMemory, readMyGames } from '@/state/roomMemory.ts';

function memory(roomId: string): RoomMemory {
  return { roomId, name: roomId, pin: '123456', role: 'player', at: 5 };
}

describe('myGamesWith', () => {
  it('puts the latest game first, once', () => {
    const games = myGamesWith([memory('a'), memory('b')], memory('b'));

    expect(games.map((game) => game.roomId)).toEqual(['b', 'a']);
  });

  it('keeps twelve games at most', () => {
    let games: RoomMemory[] = [];
    for (let index = 0; index < 15; index++) games = myGamesWith(games, memory(`room-${index}`));

    expect(games).toHaveLength(12);
    expect(games[0]?.roomId).toBe('room-14');
  });
});

describe('lookUpGame', () => {
  const kept = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
  };
  const rememberedIds = () => readMyGames(localStorage).map((game) => game.roomId);

  function serverSays(status: number, body: unknown = {}): void {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(JSON.stringify(body), { status })));
  }

  beforeEach(() => {
    vi.stubGlobal('window', { localStorage });
    kept.set(MY_GAMES_KEY, JSON.stringify([memory('a'), memory('b')]));
  });

  afterEach(() => vi.unstubAllGlobals());

  it('says how the game stands now, and who this person was in it', async () => {
    serverSays(200, { roomId: 'a', name: 'Friday', startedAt: 1, endedAt: null });

    expect(await lookUpGame(memory('a'))).toMatchObject({
      name: 'Friday',
      stage: 'playing',
      role: 'player',
      at: 5,
    });
  });

  it('forgets a game the server no longer has', async () => {
    serverSays(404);

    expect(await lookUpGame(memory('a'))).toBeNull();
    expect(rememberedIds()).toEqual(['b']);
  });

  it('keeps a game a busy server could not tell about', async () => {
    serverSays(503);

    expect(await lookUpGame(memory('a'))).toBeNull();
    expect(rememberedIds()).toEqual(['a', 'b']);
  });
});
