import type { FeedEntry } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { restartGame } from './lifecycle.ts';
import { scoreModule } from './moduleScores.ts';
import type { RoomRecord } from './room.ts';
import { member, roomWith } from './roomFixture.ts';
import { changeScoreLine } from './scoreLines.ts';
import { correctScore, explainScores, scoreVerdict } from './scores.ts';
import { moveSeat, removeSeat } from './seats.ts';
import { closeRoundStats } from './stats.ts';

const table = () =>
  roomWith([
    member({ seat: 1, name: 'Оксана' }),
    member({ seat: 2, name: 'Тарас' }),
    member({ seat: 3, name: 'Ігор' }),
  ]);
const cell = { theme: 'Пісні', price: 300 };

function verdictOn(room: RoomRecord, seat: number): FeedEntry {
  const verdict = { outcome: 'right', delta: 300, questionKind: 'simple', multiplier: 1 } as const;
  scoreVerdict(room, { ...cell, ...verdict, seat });
  return lastLine(room);
}

function moduleLine(room: RoomRecord, seat: number, delta: number): FeedEntry {
  scoreModule(room, { ...cell, seat, delta });
  return lastLine(room);
}

function lastLine(room: RoomRecord): FeedEntry {
  const line = room.feed.at(-1);
  if (!line) throw new Error('no line');
  return line;
}

const change = (room: RoomRecord, entryId: string, outcome: 'right' | 'wrong' | 'pass' | null) => ({
  to: (delta: number) => changeScoreLine(room, { entryId, outcome, delta }, 'Ведучий'),
});

describe('changing a score line', () => {
  it('moves an answer’s points by the difference, and back again', () => {
    const room = table();
    const { id } = verdictOn(room, 1);

    change(room, id, 'wrong').to(-120);
    const wrong = { score: room.scores[1], tally: { ...room.stats[0]?.tallies[1] } };
    change(room, id, 'right').to(300);

    expect(wrong).toEqual({ score: -120, tally: { right: 0, wrong: 1, won: 0, lost: 120 } });
    expect(room.scores[1]).toBe(300);
    expect(room.stats[0]?.tallies[1]).toEqual({ right: 1, wrong: 0, won: 300, lost: 0 });
  });

  it('counts a module’s points as an answer only once the host marks them', () => {
    const room = table();
    const { id } = moduleLine(room, 1, 200);

    change(room, id, null).to(150);
    const typed = { ...room.stats[0]?.tallies[1] };
    change(room, id, 'wrong').to(-300);

    expect(typed).toEqual({ right: 0, wrong: 0, won: 150, lost: 0 });
    expect(room.scores[1]).toBe(-300);
    expect(room.stats[0]?.tallies[1]).toEqual({ right: 0, wrong: 1, won: 0, lost: 300 });
    expect(change(room, id, null).to(50)).toBe(false);
  });

  it('changes a total typed over by its number only, and no answer is counted', () => {
    const room = table();
    correctScore(room, { seat: 1, score: 500 }, 'Ведучий');
    closeRoundStats(room, 0);
    const { id } = lastLine(room);

    expect(change(room, id, 'right').to(200)).toBe(false);
    expect(change(room, id, null).to(200)).toBe(true);

    expect(room.scores[1]).toBe(200);
    expect(room.stats[0]?.tallies[1]).toBeUndefined();
    expect(room.stats[0]?.scoresAfter?.[1]).toBe(200);
  });

  it('refuses points that do not fit the answer, and a change that changes nothing', () => {
    const room = table();
    const { id } = verdictOn(room, 1);

    expect(change(room, id, 'right').to(-10)).toBe(false);
    expect(change(room, id, 'wrong').to(10)).toBe(false);
    expect(change(room, id, 'pass').to(10)).toBe(false);
    expect(change(room, id, 'right').to(300)).toBe(false);
    expect(room.scores[1]).toBe(300);
  });

  it('still finds the right score after a new name and a swap of seats', () => {
    const room = table();
    const { id } = verdictOn(room, 1);
    const [oksana] = room.members;
    if (oksana) oksana.name = 'Ксеня';
    moveSeat(room, { from: 1, to: 2 }, 'Ведучий');

    change(room, id, 'wrong').to(-300);

    // A score stays with its seat when people move (D-64).
    expect(room.scores).toEqual({ 1: -300 });
  });

  it('follows its seat when one before it is removed, and closes with its own', () => {
    const room = table();
    const first = verdictOn(room, 1);
    const third = verdictOn(room, 3);

    removeSeat(room, 1, 'Ведучий');

    expect(change(room, first.id, 'wrong').to(-300)).toBe(false);
    expect(change(room, third.id, 'pass').to(0)).toBe(true);
    expect(room.scores).toEqual({ 2: 0 });
  });

  it('cannot reach into a game started over', () => {
    const room = table();
    const { id } = verdictOn(room, 1);

    restartGame(room);

    expect(change(room, id, 'wrong').to(-300)).toBe(false);
    expect(room.scores).toEqual({});
  });
});

describe('a reason said after the numbers', () => {
  const scoreLines = (room: RoomRecord) =>
    room.feed.flatMap(({ detail }) => (detail?.kind === 'score' ? [detail] : []));

  it('goes to the latest line of each seat', () => {
    const room = table();
    for (const [seat, score] of [
      [1, 100],
      [1, 200],
      [2, 300],
    ] as const) {
      correctScore(room, { seat, score }, 'Ведучий');
    }

    expect(explainScores(room, [1, 2], 'помилка')).toBe(true);
    expect(scoreLines(room).map(({ reason }) => reason)).toEqual([undefined, 'помилка', 'помилка']);
  });

  it('never replaces a reason already given', () => {
    const room = table();
    correctScore(room, { seat: 1, score: 100, reason: 'бонус' }, 'Ведучий');

    expect(explainScores(room, [1], 'помилка')).toBe(false);
    expect(scoreLines(room)[0]?.reason).toBe('бонус');
  });
});
