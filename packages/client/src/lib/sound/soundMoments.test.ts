import { type FeedEntry, NO_MODULE_CONTROLS, type OpenQuestion } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import {
  gameSoundsPlayHere,
  presenting,
  type SoundView,
  soundMomentsBetween,
} from '@/lib/sound/soundMoments.ts';

const question: OpenQuestion = {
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

const board: SoundView = {
  phase: 'playing',
  feed: [],
  game: { show: null, open: null, final: null },
};
const withOpen = (open: OpenQuestion, feed: FeedEntry[] = []): SoundView => ({
  ...board,
  feed,
  game: { show: null, open, final: null },
});
const verdict = (id: string, outcome: 'right' | 'wrong', delta: number): FeedEntry => ({
  id,
  at: 0,
  kind: 'event',
  who: 'Оксана',
  event: 'verdict',
  detail: {
    kind: 'verdict',
    subject: 'Оксана',
    seat: 1,
    questionKind: 'simple',
    round: 0,
    outcome,
    before: 0,
    delta,
    multiplier: 1,
    theme: 'Кіно',
    price: Math.abs(delta),
  },
});
const revealed = { right: ['A'], content: [] };

describe('presenting', () => {
  it('lasts through a round’s card and its themes, and ends with the board', () => {
    const show = (step: 'package' | 'round' | 'roundThemes' | 'chooseFirst') => ({
      ...board,
      game: { show: { step, startedAt: 0, until: 1, candidates: [] }, open: null, final: null },
    });

    expect(presenting(show('round'))).toBe(true);
    expect(presenting(show('roundThemes'))).toBe(true);
    expect(presenting(show('package'))).toBe(false);
    expect(presenting(show('chooseFirst'))).toBe(false);
    expect(presenting(board)).toBe(false);
  });
});

describe('soundMomentsBetween', () => {
  it('announces a round, then its themes', () => {
    const show = (step: 'round' | 'roundThemes') => ({
      ...board,
      game: { show: { step, startedAt: 0, until: 1, candidates: [] }, open: null, final: null },
    });

    expect(soundMomentsBetween(board, show('round'))).toEqual(['roundBegins']);
    expect(soundMomentsBetween(show('round'), show('roundThemes'))).toEqual(['roundThemes']);
  });

  it("plays the themes' music while the whole game's themes are presented too", () => {
    const show = (step: 'package' | 'gameThemes') => ({
      ...board,
      game: { show: { step, startedAt: 0, until: 1, candidates: [] }, open: null, final: null },
    });

    expect(soundMomentsBetween(show('package'), show('gameThemes'))).toEqual(['roundThemes']);
    expect(presenting(show('gameThemes'))).toBe(true);
  });

  it("plays a special question's card once, when it comes up", () => {
    const card = { ...question, kind: 'noRisk' as const, announcing: true, kindAnnounced: true };
    const before = withOpen({ ...card, kindAnnounced: false });

    expect(soundMomentsBetween(before, withOpen(card))).toEqual(['noRisk']);
    expect(soundMomentsBetween(withOpen(card), withOpen(card))).toEqual([]);
  });

  it('plays the cat when its hand-over comes up after the theme and price', () => {
    const cat = { ...question, kind: 'secret' as const };

    expect(soundMomentsBetween(withOpen({ ...cat, announcing: true }), withOpen(cat))).toEqual([
      'cat',
    ]);
  });

  it('applauds a right answer — the big applause from 2000 — and boos a wrong one', () => {
    const before = withOpen(question);

    expect(soundMomentsBetween(before, withOpen(question, [verdict('a', 'right', 500)]))).toEqual([
      'right',
    ]);
    expect(soundMomentsBetween(before, withOpen(question, [verdict('b', 'right', 2000)]))).toEqual([
      'rightBig',
    ]);
    expect(soundMomentsBetween(before, withOpen(question, [verdict('c', 'wrong', -300)]))).toEqual([
      'wrong',
    ]);
  });

  it('boos a wrong answer the host judges inside a module, and keeps the applause for its result', () => {
    const judged = (id: string, outcome: 'right' | 'wrong'): FeedEntry => ({
      id,
      at: 0,
      kind: 'event',
      who: 'Ведучий',
      event: 'moduleJudged',
      detail: { kind: 'moduleJudged', subject: 'Оксана', outcome },
    });
    const before = withOpen(question);

    expect(soundMomentsBetween(before, withOpen(question, [judged('a', 'wrong')]))).toEqual([
      'wrong',
    ]);
    expect(soundMomentsBetween(before, withOpen(question, [judged('b', 'right')]))).toEqual([]);
  });

  it('stays quiet on a wrong answer inside a module that sounds its own verdicts', () => {
    const quiet: FeedEntry = {
      id: 'q',
      at: 0,
      kind: 'event',
      who: 'Ведучий',
      event: 'moduleJudged',
      detail: { kind: 'moduleJudged', subject: 'Оксана', outcome: 'wrong', quiet: true },
    };

    expect(soundMomentsBetween(withOpen(question), withOpen(question, [quiet]))).toEqual([]);
  });

  it("applauds a module cell's accepted result, and says nobody got one that moved nothing", () => {
    const module = {
      ref: 'speed-round@0.1.0',
      settings: {},
      controls: NO_MODULE_CONTROLS,
      race: null,
      timers: {},
      proposal: { scores: [{ seat: 1, delta: 700 }], summary: '7 / 10' },
    };
    const playing = { ...question, module };
    const done = { ...playing, reveal: revealed };
    const scored: FeedEntry = {
      id: 's',
      at: 0,
      kind: 'event',
      who: 'Ведучий',
      event: 'scoreChanged',
      detail: { kind: 'score', subject: 'Оксана', from: 0, to: 700 },
    };

    expect(soundMomentsBetween(withOpen(playing), withOpen(done, [scored]))).toEqual(['right']);
    expect(soundMomentsBetween(withOpen(playing), withOpen(done))).toEqual(['nobody']);
  });

  it('says nobody got it when the answer shows with no right verdict — and not otherwise', () => {
    const shown = { ...question, reveal: revealed };
    const won = {
      ...shown,
      verdicts: { 1: { outcome: 'right' as const, delta: 300 } },
    };

    expect(soundMomentsBetween(withOpen(question), withOpen(shown))).toEqual(['nobody']);
    expect(soundMomentsBetween(withOpen(question), withOpen(won))).toEqual([]);
  });

  it('marks the end of the game', () => {
    expect(soundMomentsBetween(board, { ...board, phase: 'ended' })).toEqual(['winner']);
  });
});

describe('gameSoundsPlayHere', () => {
  const quiet = { watchersOnlySound: true, watcherPresent: true };

  it("follows the room's rule until the device's own switch is used", () => {
    const untouched = { gameSounds: true, gameSoundsChosen: false };

    expect(gameSoundsPlayHere(untouched, { ...quiet, role: 'player' })).toBe(false);
    expect(gameSoundsPlayHere(untouched, { ...quiet, role: 'watcher' })).toBe(true);
    expect(gameSoundsPlayHere(untouched, { ...quiet, role: 'host', watcherPresent: false })).toBe(
      true,
    );
  });

  it("keeps the device's own choice, whatever the room says", () => {
    expect(
      gameSoundsPlayHere(
        { gameSounds: true, gameSoundsChosen: true },
        { ...quiet, role: 'player' },
      ),
    ).toBe(true);
    expect(
      gameSoundsPlayHere(
        { gameSounds: false, gameSoundsChosen: true },
        { watchersOnlySound: false, watcherPresent: true, role: 'watcher' },
      ),
    ).toBe(false);
  });
});
