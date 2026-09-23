import type { GameRules, OpenQuestion } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { activeTimer } from '@/screens/game/activeTimer.ts';

const rules: GameRules = {
  thinkSeconds: 20,
  answerSeconds: 10,
  falseStart: true,
  penalty: true,
  automatic: false,
  watchersOnlySound: false,
};

const unarmed: OpenQuestion = {
  themeIndex: 0,
  questionIndex: 0,
  kind: 'simple',
  prompt: [],
  shownAt: 0,
  race: null,
  lockedOut: [],
  falseStarts: [],
  wrongLabels: [],
  thinkDeadline: null,
  pausedAt: null,
  answerDeadline: null,
  reveal: null,
};
const armed: OpenQuestion = {
  ...unarmed,
  race: { openedAt: 1_000, winnerSeat: null },
  thinkDeadline: 21_000,
};
const held: OpenQuestion = {
  ...armed,
  race: { openedAt: 1_000, winnerSeat: 1 },
  pausedAt: 5_000,
  answerDeadline: 15_000,
};

describe('activeTimer', () => {
  it('shows nothing with no question open', () => {
    expect(activeTimer(null, rules)).toEqual({ deadline: null, totalMs: 0 });
  });

  it('shows nothing before the buzzers are ever armed', () => {
    expect(activeTimer(unarmed, rules)).toEqual({ deadline: null, totalMs: 0 });
  });

  it("runs the table's own think clock while the buzzers are armed", () => {
    expect(activeTimer(armed, rules)).toEqual({ deadline: 21_000, totalMs: 20_000 });
  });

  it("runs the answerer's own clock once somebody holds the floor", () => {
    expect(activeTimer(held, rules)).toEqual({ deadline: 15_000, totalMs: 10_000 });
  });

  it('shows nothing once the question is decided', () => {
    const decided = { ...held, reveal: { right: ['Inception'], content: [] } };

    expect(activeTimer(decided, rules)).toEqual({ deadline: null, totalMs: 0 });
  });
});
