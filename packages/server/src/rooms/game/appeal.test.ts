import type { OpenQuestion } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import {
  type AppealTable,
  appealChanges,
  appealOptions,
  appealOutcome,
  startAppeal,
  type VerdictLine,
  voteAppeal,
} from './appeal.ts';

function shown(kind: OpenQuestion['kind'] = 'simple'): OpenQuestion {
  return {
    kind,
    shownAt: 0,
    answers: {},
    reveal: { right: ['Лісабон'], content: [] },
  } as unknown as OpenQuestion;
}

const line = (seat: number, outcome: VerdictLine['outcome'], id = `${seat}`): VerdictLine => ({
  entryId: id,
  seat,
  outcome,
  multiplier: 1,
});

function table(lines: VerdictLine[], present = [1, 2, 3, 4]): AppealTable {
  return { on: true, present, barred: [], lines };
}

describe('appealOptions', () => {
  it('offers «Апеляція» to whoever was judged wrong, «Невірно» to the others against the right answer', () => {
    const lines = [line(1, 'wrong'), line(2, 'right')];

    expect(appealOptions(shown(), table(lines))).toEqual({ mine: [1], against: [1, 3, 4] });
  });

  it('offers nothing before the answer is shown, or with appeals off', () => {
    const lines = [line(1, 'wrong')];

    expect(appealOptions({ ...shown(), reveal: null }, table(lines))).toEqual({
      mine: [],
      against: [],
    });
    expect(appealOptions(shown(), { ...table(lines), on: false }).mine).toEqual([]);
  });

  it('keeps «Невірно» for four players or more, and off a question everyone answered', () => {
    const lines = [line(1, 'right')];

    expect(appealOptions(shown(), table(lines, [1, 2, 3])).against).toEqual([]);
    expect(appealOptions(shown('forAll'), table(lines)).against).toEqual([]);
  });

  it('lets each seat appeal once a question, and never one the host barred', () => {
    const open = { ...shown(), appealed: [1] };
    const lines = [line(1, 'wrong'), line(2, 'wrong')];

    expect(appealOptions(open, { ...table(lines), barred: [2] }).mine).toEqual([]);
  });
});

describe('the vote', () => {
  it('asks everyone present but the two in the dispute, the time running', () => {
    const open = shown();

    startAppeal(open, table([line(1, 'wrong')]), { kind: 'mine', by: 1, now: 1_000 });

    expect(open.appeal).toMatchObject({ by: 1, about: 1, voters: [2, 3, 4], deadline: 31_000 });
  });

  it('accepts an appeal a strict majority holds right — the host outvoted', () => {
    const open = shown();
    startAppeal(open, table([line(1, 'wrong')]), { kind: 'mine', by: 1, now: 0 });

    voteAppeal(open, { seat: 2, right: true });
    voteAppeal(open, { seat: 3, right: true });

    expect(appealOutcome(open, 1)).toBe('accepted');
  });

  it('keeps the verdict on a tie once everyone has voted', () => {
    const open = shown();
    startAppeal(open, table([line(1, 'wrong')], [1, 2, 3]), { kind: 'mine', by: 1, now: 0 });

    voteAppeal(open, { seat: 2, right: true });
    voteAppeal(open, { seat: 3, right: false });

    expect(appealOutcome(open, 1)).toBe('rejected');
  });

  it('turns down «Невірно» unless the table holds the answer wrong', () => {
    const open = shown();
    startAppeal(open, table([line(2, 'right')]), { kind: 'against', by: 1, now: 0 });

    voteAppeal(open, { seat: 3, right: false });

    expect(appealOutcome(open, 1)).toBeNull();
    voteAppeal(open, { seat: 4, right: true });
    expect(appealOutcome(open, 1)).toBe('rejected');
  });

  it('stays open for the host when there is nobody to ask — one player at the table', () => {
    const open = shown();
    startAppeal(open, table([line(1, 'wrong')], [1]), { kind: 'mine', by: 1, now: 0 });

    expect(open.appeal?.voters).toEqual([]);
    expect(appealOutcome(open, 1)).toBeNull();
    expect(appealOutcome(open, 31_000)).toBe('rejected');
  });

  it('decides on what it has once the time is up', () => {
    const open = shown();
    startAppeal(open, table([line(1, 'wrong')]), { kind: 'mine', by: 1, now: 0 });

    expect(appealOutcome(open, 29_000)).toBeNull();
    expect(appealOutcome(open, 31_000)).toBe('rejected');
  });

  it('counts a voter once, and nobody who was not asked', () => {
    const open = shown();
    startAppeal(open, table([line(1, 'wrong')]), { kind: 'mine', by: 1, now: 0 });

    expect(voteAppeal(open, { seat: 2, right: true })).toBe(true);
    expect(voteAppeal(open, { seat: 2, right: false })).toBe(false);
    expect(voteAppeal(open, { seat: 1, right: true })).toBe(false);
  });
});

describe('appealChanges', () => {
  it('makes the wrong answer right and undoes whoever answered after it', () => {
    const open = shown();
    const lines = [line(1, 'wrong', 'a'), line(2, 'right', 'b')];
    startAppeal(open, table(lines), { kind: 'mine', by: 1, now: 0 });

    expect(appealChanges(open, lines)).toEqual([
      { line: lines[0], outcome: 'right' },
      { line: lines[1], outcome: 'pass' },
    ]);
  });

  it('undoes nobody else on a question everyone answered', () => {
    const open = shown('forAll');
    const lines = [line(1, 'wrong', 'a'), line(2, 'right', 'b')];
    startAppeal(open, table(lines), { kind: 'mine', by: 1, now: 0 });

    expect(appealChanges(open, lines)).toEqual([{ line: lines[0], outcome: 'right' }]);
  });

  it('makes the right answer wrong for «Невірно»', () => {
    const open = shown();
    const lines = [line(2, 'right', 'b')];
    startAppeal(open, table(lines), { kind: 'against', by: 1, now: 0 });

    expect(appealChanges(open, lines)).toEqual([{ line: lines[0], outcome: 'wrong' }]);
  });
});
