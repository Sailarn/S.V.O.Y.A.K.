import {
  DEFAULT_SOUND_MAP,
  type GameRules,
  type OpenQuestion,
  PICK_SECONDS,
} from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { activeTimer, pickTimer } from '@/screens/game/activeTimer.ts';

const rules: GameRules = {
  thinkSeconds: 20,
  answerSeconds: 10,
  falseStart: true,
  falseStartSeconds: 3,
  penalty: true,
  automatic: false,
  watchersOnlySound: false,
  finalForEveryone: false,
  autoPause: true,
  soundMap: DEFAULT_SOUND_MAP,
};

const unarmed: OpenQuestion = {
  themeIndex: 0,
  questionIndex: 0,
  kind: 'simple',
  prompt: [],
  announcing: false,
  kindAnnounced: false,
  step: 0,
  playback: { playing: false, at: 0, anchoredAt: 0, heldSince: null },
  answerPlayback: null,
  stepStartedAt: null,
  stepUntil: null,
  shownAt: 0,
  race: null,
  lockedOut: [],
  passed: [],
  falseStartUntil: {},
  wrongLabels: [],
  answers: {},
  verdicts: {},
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
    expect(activeTimer({ open: null, pausedSince: null }, rules)).toEqual({
      deadline: null,
      totalMs: 0,
      frozenAt: null,
    });
  });

  it('shows nothing before the buzzers are ever armed', () => {
    expect(activeTimer({ open: unarmed, pausedSince: null }, rules)).toEqual({
      deadline: null,
      totalMs: 0,
      frozenAt: null,
    });
  });

  it("runs the table's own think clock while the buzzers are armed", () => {
    expect(activeTimer({ open: armed, pausedSince: null }, rules)).toEqual({
      deadline: 21_000,
      totalMs: 20_000,
      frozenAt: null,
    });
  });

  it("runs the answerer's own clock once somebody holds the floor", () => {
    expect(activeTimer({ open: held, pausedSince: null }, rules)).toEqual({
      deadline: 15_000,
      totalMs: 10_000,
      frozenAt: null,
    });
  });

  it('shows nothing once the question is decided', () => {
    const decided = { ...held, reveal: { right: ['Inception'], content: [] } };

    expect(activeTimer({ open: decided, pausedSince: null }, rules)).toEqual({
      deadline: null,
      totalMs: 0,
      frozenAt: null,
    });
  });

  it('stands still at the moment the host paused', () => {
    expect(activeTimer({ open: held, pausedSince: 9_000 }, rules)).toEqual({
      deadline: 15_000,
      totalMs: 10_000,
      frozenAt: 9_000,
    });
  });

  it("runs everyone's writing clock on an everyone-answers question", () => {
    const writing = {
      ...unarmed,
      kind: 'forAll' as const,
      allAnswer: { pending: [1, 2] },
      answerDeadline: 40_000,
    };

    expect(activeTimer({ open: writing, pausedSince: null }, rules)).toEqual({
      deadline: 40_000,
      totalMs: 10_000,
      frozenAt: null,
    });
  });
});

describe("activeTimer with a question's own answer time", () => {
  it('runs the buzz-in window for that time', () => {
    const own = { ...armed, answerSeconds: 45 };

    expect(activeTimer({ open: own, pausedSince: null }, rules).totalMs).toBe(45_000);
  });

  it("leaves the buzzer winner the room's own answer time", () => {
    const own = { ...held, answerSeconds: 45 };

    expect(activeTimer({ open: own, pausedSince: null }, rules).totalMs).toBe(10_000);
  });
});

describe('pickTimer', () => {
  it('runs the whole pick window while the board waits on the picker', () => {
    expect(pickTimer({ pickDeadline: 70_000, pausedSince: null })).toEqual({
      deadline: 70_000,
      totalMs: PICK_SECONDS * 1000,
      frozenAt: null,
    });
  });

  it('stands still where a pause found it', () => {
    expect(pickTimer({ pickDeadline: 70_000, pausedSince: 40_000 }).frozenAt).toBe(40_000);
  });

  it('is no clock at all when nobody is picking', () => {
    expect(pickTimer({ pickDeadline: null, pausedSince: null }).deadline).toBeNull();
  });
});
