import { type FeedEntry, NO_MODULE_CONTROLS, type OpenQuestion } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import {
  gameSoundsPlayHere,
  presenting,
  resultMoments,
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

  it('marks the end of the game', () => {
    expect(soundMomentsBetween(board, { ...board, phase: 'ended' })).toEqual(['winner']);
  });
});

describe('resultMoments', () => {
  const shown = { ...question, reveal: revealed };
  const judgedInside = (outcome: 'right' | 'wrong', quiet = false): FeedEntry => ({
    id: 'judged',
    at: 0,
    kind: 'event',
    who: 'Ведучий',
    event: 'moduleJudged',
    detail: { kind: 'moduleJudged', subject: 'Оксана', outcome, ...(quiet ? { quiet } : {}) },
  });

  it('applauds a right answer, the big applause from 2000, or the plain one where the set has no big one', () => {
    const before = withOpen(question);

    expect(resultMoments(before, withOpen(shown, [verdict('a', 'right', 500)]))).toEqual(['right']);
    expect(resultMoments(before, withOpen(shown, [verdict('b', 'right', 2000)]))).toEqual([
      'rightBig',
      'right',
    ]);
  });

  it('boos a wrong answer the question goes on after', () => {
    const after = withOpen(question, [verdict('a', 'wrong', -300)]);

    expect(resultMoments(withOpen(question), after)).toEqual(['wrong']);
  });

  it('makes one sound of a wrong answer that ends the question: «wrong», else «nobody»', () => {
    const auction = { ...question, kind: 'stake' as const };
    const after = withOpen({ ...auction, reveal: revealed }, [verdict('a', 'wrong', -300)]);

    expect(resultMoments(withOpen(auction), after)).toEqual(['wrong', 'nobody']);
  });

  it('makes one sound of everyone’s answers judged at once', () => {
    const before = withOpen(question);
    const allWrong = [verdict('a', 'wrong', -300), verdict('b', 'wrong', -300)];
    const oneRight = [...allWrong, verdict('c', 'right', 300)];
    const oneBig = [...oneRight, verdict('d', 'right', 2500)];

    expect(resultMoments(before, withOpen(shown, allWrong))).toEqual(['wrong', 'nobody']);
    expect(resultMoments(before, withOpen(shown, oneRight))).toEqual(['right']);
    expect(resultMoments(before, withOpen(shown, oneBig))).toEqual(['rightBig', 'right']);
  });

  it('says nobody got it when the answer shows with no answer to judge, and not otherwise', () => {
    const won = { ...shown, verdicts: { 1: { outcome: 'right' as const, delta: 300 } } };

    expect(resultMoments(withOpen(question), withOpen(shown))).toEqual(['nobody']);
    expect(resultMoments(withOpen(question), withOpen(won))).toEqual([]);
    expect(resultMoments(withOpen(shown), withOpen(shown))).toEqual([]);
  });

  it('boos a wrong answer the host judges inside a module, unless the module sounds its own', () => {
    const before = withOpen(question);

    expect(resultMoments(before, withOpen(question, [judgedInside('wrong')]))).toEqual(['wrong']);
    expect(resultMoments(before, withOpen(question, [judgedInside('right')]))).toEqual([]);
    expect(resultMoments(before, withOpen(question, [judgedInside('wrong', true)]))).toEqual([]);
  });

  it("applauds the points of a module's accepted result, and says nobody got one without any", () => {
    const module = {
      ref: 'speed-round@0.1.0',
      settings: {},
      controls: NO_MODULE_CONTROLS,
      race: null,
      timers: {},
      proposal: { scores: [{ seat: 1, delta: 700 }], summary: '7 / 10' },
    };
    const playing = withOpen({ ...question, module });
    const done = { ...question, module, reveal: revealed };
    const scored = (id: string, delta: number): FeedEntry => ({
      id,
      at: 0,
      kind: 'event',
      who: 'Оксана',
      event: 'moduleScore',
      detail: {
        kind: 'moduleScore',
        subject: 'Оксана',
        seat: 1,
        round: 0,
        theme: 'Кіно',
        price: 300,
        before: 0,
        delta,
      },
    });

    expect(resultMoments(playing, withOpen(done, [scored('a', 700)]))).toEqual(['right']);
    expect(resultMoments(playing, withOpen(done, [scored('a', -100), scored('b', 2000)]))).toEqual([
      'rightBig',
      'right',
    ]);
    expect(resultMoments(playing, withOpen(done))).toEqual(['nobody']);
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
