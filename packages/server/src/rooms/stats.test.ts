import { describe, expect, it } from 'vitest';
import { member, roomWith } from './roomFixture.ts';
import { changeScoreLine } from './scoreLines.ts';
import { scoreVerdict } from './scores.ts';
import { closeRoundStats, countVerdict } from './stats.ts';

const seated = () => roomWith([member({ seat: 1, name: 'Оксана' }), member({ seat: 2 })]);
const verdict = {
  seat: 1,
  questionKind: 'simple' as const,
  multiplier: 1,
  theme: 'Кіно',
  price: 300,
};

describe('countVerdict', () => {
  it('counts right and wrong answers, and the points they won and lost', () => {
    const room = seated();

    countVerdict(room, { round: 0, seat: 1, outcome: 'right', delta: 300 });
    countVerdict(room, { round: 0, seat: 1, outcome: 'wrong', delta: -200 });
    countVerdict(room, { round: 1, seat: 1, outcome: 'wrong', delta: 0 });

    expect(room.stats[0]?.tallies[1]).toEqual({ right: 1, wrong: 1, won: 300, lost: 200 });
    expect(room.stats[1]?.tallies[1]).toEqual({ right: 0, wrong: 1, won: 0, lost: 0 });
  });

  it('counts a module cell’s points as won or lost, never as an answer', () => {
    const room = seated();

    countVerdict(room, { round: 0, seat: 1, outcome: 'module', delta: 150 });
    countVerdict(room, { round: 0, seat: 1, outcome: 'module', delta: -50 });

    expect(room.stats[0]?.tallies[1]).toEqual({ right: 0, wrong: 0, won: 150, lost: 50 });
  });

  it('counts nothing for a pass: nobody answered', () => {
    const room = seated();

    countVerdict(room, { round: 0, seat: 1, outcome: 'pass', delta: 0 });

    expect(room.stats).toEqual({});
  });
});

describe('a verdict the host changes', () => {
  it('moves the tally, and the scores kept for rounds over since', () => {
    const room = seated();
    scoreVerdict(room, { ...verdict, outcome: 'wrong', delta: -300 });
    closeRoundStats(room, 0);
    const entryId = room.feed.find((entry) => entry.event === 'verdict')?.id ?? '';

    changeScoreLine(room, { entryId, outcome: 'right', delta: 300 }, 'Ведучий');

    expect(room.stats[0]?.tallies[1]).toEqual({ right: 1, wrong: 0, won: 300, lost: 0 });
    expect(room.stats[0]?.scoresAfter?.[1]).toBe(300);
    expect(room.scores[1]).toBe(300);
  });
});

describe('closeRoundStats', () => {
  it('keeps every score as it stood when the round was over', () => {
    const room = seated();
    room.scores = { 1: 500, 2: -100 };

    closeRoundStats(room, 0);
    room.scores[1] = 900;

    expect(room.stats[0]?.scoresAfter).toEqual({ 1: 500, 2: -100 });
  });
});
