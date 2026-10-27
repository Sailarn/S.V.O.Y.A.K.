import { describe, expect, it } from 'vitest';
import type { ContinueOffer } from '@/state/continue.ts';
import { myGameOffers } from '@/state/myGames.ts';
import { myGamesWith, type RoomMemory } from '@/state/roomMemory.ts';

function memory(roomId: string): RoomMemory {
  return { roomId, name: roomId, pin: '123456', role: 'player', at: 0 };
}

function offer(roomId: string, stage: ContinueOffer['stage'] = 'playing'): ContinueOffer {
  return { roomId, name: roomId, packName: 'Пак', players: 2, seats: 4, stage, returning: true };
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

describe('myGameOffers', () => {
  it('lists the games the server still has', () => {
    const offers = myGameOffers([memory('a'), memory('b')], [offer('a'), null], null);

    expect(offers.map((each) => each.roomId)).toEqual(['a']);
  });

  it('leaves out the game the Continue card already offers', () => {
    const offers = myGameOffers([memory('a'), memory('b')], [offer('a'), offer('b')], 'a');

    expect(offers.map((each) => each.roomId)).toEqual(['b']);
  });

  it('still lists the last game when it is over, since Continue only offers one being played', () => {
    const offers = myGameOffers([memory('a')], [offer('a', 'ended')], 'a');

    expect(offers).toHaveLength(1);
  });
});
