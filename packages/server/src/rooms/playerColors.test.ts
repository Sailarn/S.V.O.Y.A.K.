import { type FeedDetail, PLAYER_COLORS } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { colorOf, colorsOf } from './playerColors.ts';
import type { Member } from './room.ts';

function player(name: string, more: Partial<Member> = {}): Member {
  const place = { token: name, seat: 1, pic: null, connected: true, ready: false } as const;
  return { ...place, role: 'player', name, ...more };
}

describe('colorOf', () => {
  it('gives each player the first colour nobody in the room has', () => {
    const [one, two, three] = [player('А', { color: 0 }), player('Б', { color: 2 }), player('В')];

    expect(colorOf({ members: [one, two, three] }, three)).toBe(1);
  });

  it('stays the same through a new name and another seat', () => {
    const one = player('А');
    const room = { members: [player('Б', { color: 0 }), one] };
    const first = colorOf(room, one);

    one.name = 'Новий';
    one.seat = 4;

    expect(colorOf(room, one)).toBe(first);
  });

  it('has one for every seat a room may have', () => {
    const members = Array.from({ length: PLAYER_COLORS }, (_, index) => player(`${index}`));

    const colors = members.map((member) => colorOf({ members }, member));

    expect(new Set(colors).size).toBe(PLAYER_COLORS);
  });
});

describe('colorsOf', () => {
  const members = [
    player('А', { color: 0 }),
    player('Б', { color: 1 }),
    player('В', { color: 2 }),
    player('Ведучий', { role: 'host', seat: null }),
  ];

  it('has the colours of the players a line names, and none for the host', () => {
    const swap = { kind: 'seats', subject: 'А', other: 'Б', from: 1, to: 2 } as const;
    const unscored: FeedDetail = {
      kind: 'unscored',
      theme: 'Кіно',
      price: 100,
      questionKind: 'simple',
      round: 0,
      ending: 'wrong',
      holder: 'А',
      passed: ['Б', 'В'],
    };

    expect(colorsOf({ members }, { who: 'Ведучий', detail: swap })).toEqual({
      colors: { А: 0, Б: 1 },
    });
    expect(colorsOf({ members }, { who: '', detail: unscored })).toEqual({
      colors: { А: 0, Б: 1, В: 2 },
    });
    expect(colorsOf({ members }, { who: 'Ведучий' })).toEqual({});
  });

  it('leaves a line that brings its own colours as it is', () => {
    expect(colorsOf({ members }, { who: 'А', colors: { А: 7 } })).toEqual({ colors: { А: 7 } });
  });
});
