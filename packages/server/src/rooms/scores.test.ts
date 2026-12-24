import { describe, expect, it } from 'vitest';
import { member, roomWith } from './roomFixture.ts';
import { addScore, correctScore } from './scores.ts';

describe('addScore', () => {
  it('starts a seat from zero', () => {
    const room = roomWith([member({ seat: 1 })]);

    addScore(room, 1, 300);

    expect(room.scores[1]).toBe(300);
  });

  it('adds to whatever the seat already has, including going negative', () => {
    const room = roomWith([member({ seat: 1 })]);
    room.scores[1] = 100;

    addScore(room, 1, -300);

    expect(room.scores[1]).toBe(-200);
  });
});

describe('correctScore', () => {
  it("keeps the host's reason with the change in the feed", () => {
    const room = roomWith([member({ seat: 1, name: 'Оксана' })]);

    correctScore(room, { seat: 1, score: 500, reason: 'апеляція' }, 'Богдан');

    expect(room.feed.at(-1)?.detail).toEqual({
      kind: 'score',
      subject: 'Оксана',
      seat: 1,
      round: 0,
      from: 0,
      to: 500,
      reason: 'апеляція',
    });
  });

  it("sets a seat's score and says so in the feed, from and to", () => {
    const room = roomWith([member({ seat: 1, name: 'Оксана' })]);
    room.scores[1] = 800;

    expect(correctScore(room, { seat: 1, score: 1200 }, 'Богдан')).toBe(true);

    expect(room.scores[1]).toBe(1200);
    expect(room.feed.at(-1)).toMatchObject({
      kind: 'event',
      event: 'scoreChanged',
      who: 'Богдан',
      detail: { kind: 'score', subject: 'Оксана', from: 800, to: 1200 },
    });
  });

  it('names a seat by the nickname bound to it when nobody sits there right now', () => {
    const room = roomWith([]);
    room.bound[2] = 'Ігор';
    room.scores[2] = 0;

    correctScore(room, { seat: 2, score: -100 }, 'Богдан');

    expect(room.feed.at(-1)?.detail).toMatchObject({ subject: 'Ігор', seat: 2, from: 0, to: -100 });
  });

  it('refuses a seat nobody ever played, and a score that does not change', () => {
    const room = roomWith([member({ seat: 1 })]);
    room.scores[1] = 500;

    expect(correctScore(room, { seat: 7, score: 100 }, 'Богдан')).toBe(false);
    expect(correctScore(room, { seat: 1, score: 500 }, 'Богдан')).toBe(false);
    expect(room.feed).toEqual([]);
  });
});
