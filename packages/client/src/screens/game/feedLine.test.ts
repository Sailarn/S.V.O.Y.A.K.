import type { FeedEntry } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { feedLine, unscoredExtras } from '@/screens/game/feedLine.ts';

const base = { id: '1', at: 0, kind: 'event' as const, who: 'Богдан' };

describe('feedLine', () => {
  it('reads a plain event by its own name, with who did it', () => {
    const entry: FeedEntry = { ...base, event: 'paused' };

    expect(feedLine(entry)).toEqual({ key: 'feed.paused', params: { who: 'Богдан' } });
  });

  it('says how long somebody was away', () => {
    const entry: FeedEntry = {
      ...base,
      event: 'back',
      detail: { kind: 'absence', seconds: 161 },
    };

    expect(feedLine(entry)).toEqual({
      key: 'feed.absence',
      params: { who: 'Богдан', time: '2:41' },
    });
  });

  it('carries a score change from and to', () => {
    const entry: FeedEntry = {
      ...base,
      event: 'scoreChanged',
      detail: { kind: 'score', subject: 'Оксана', from: 800, to: 1200 },
    };

    expect(feedLine(entry)).toEqual({
      key: 'feed.scoreChanged',
      params: { who: 'Богдан', subject: 'Оксана', from: 800, to: 1200 },
    });
  });

  it("adds the host's reason when the change has one", () => {
    const entry: FeedEntry = {
      ...base,
      event: 'scoreChanged',
      detail: { kind: 'score', subject: 'Оксана', from: 800, to: 1200, reason: 'апеляція' },
    };

    expect(feedLine(entry)).toEqual({
      key: 'feed.scoreChangedBecause',
      params: { who: 'Богдан', subject: 'Оксана', from: 800, to: 1200, reason: 'апеляція' },
    });
  });

  it("tells an appeal of one's own answer from one against somebody else's, and how it ended", () => {
    const appeal = (event: FeedEntry['event'], mine: boolean): FeedEntry => ({
      ...base,
      event,
      detail: { kind: 'appeal', subject: 'Оксана', mine },
    });

    expect(feedLine(appeal('appealStarted', true)).key).toBe('feed.appealMine');
    expect(feedLine(appeal('appealStarted', false)).key).toBe('feed.appealAgainst');
    expect(feedLine(appeal('appealAccepted', true)).key).toBe('feed.appealAccepted');
    expect(feedLine(appeal('appealRejected', false)).key).toBe('feed.appealRejected');
  });

  it('tells a swap of two people from a move into an empty seat', () => {
    const swap: FeedEntry = {
      ...base,
      event: 'seatsChanged',
      detail: { kind: 'seats', subject: 'Оксана', other: 'Ігор', from: 1, to: 2 },
    };
    const move: FeedEntry = {
      ...base,
      event: 'seatsChanged',
      detail: { kind: 'seats', subject: 'Оксана', other: null, from: 1, to: 3 },
    };

    expect(feedLine(swap).key).toBe('feed.seatsSwapped');
    expect(feedLine(move)).toEqual({
      key: 'feed.seatMoved',
      params: { who: 'Богдан', subject: 'Оксана', from: 1, to: 3 },
    });
  });

  it('tells a seat added from one removed, and who went with a removed one', () => {
    const added: FeedEntry = {
      ...base,
      event: 'seatAdded',
      detail: { kind: 'seat', seat: 4, subject: null },
    };
    const emptied: FeedEntry = {
      ...base,
      event: 'seatRemoved',
      detail: { kind: 'seat', seat: 2, subject: null },
    };
    const sentOut: FeedEntry = {
      ...base,
      event: 'seatRemoved',
      detail: { kind: 'seat', seat: 2, subject: 'Петро' },
    };

    expect(feedLine(added)).toEqual({ key: 'feed.seatAdded', params: { who: 'Богдан', seat: 4 } });
    expect(feedLine(emptied).key).toBe('feed.seatRemoved');
    expect(feedLine(sentOut)).toEqual({
      key: 'feed.seatRemovedWith',
      params: { who: 'Богдан', seat: 2, subject: 'Петро' },
    });
  });

  it("reads the host's verdict inside a module as the answerer and right or wrong", () => {
    const entry: FeedEntry = {
      ...base,
      event: 'moduleJudged',
      detail: { kind: 'moduleJudged', subject: 'Оксана', outcome: 'wrong' },
    };

    expect(feedLine(entry)).toEqual({
      key: 'feed.moduleWrong',
      params: { who: 'Богдан', subject: 'Оксана' },
    });
  });

  it('reads a verdict as the answerer and the signed change', () => {
    const verdict = (delta: number): FeedEntry => ({
      ...base,
      who: 'Дмитро',
      event: 'verdict',
      detail: {
        kind: 'verdict',
        subject: 'Дмитро',
        seat: 1,
        questionKind: 'simple',
        round: 0,
        outcome: delta > 0 ? 'right' : 'wrong',
        before: 0,
        delta,
        multiplier: 1,
        theme: 'Кіно',
        price: 300,
      },
    });

    expect(feedLine(verdict(300))).toEqual({
      key: 'feed.verdict',
      params: { who: 'Дмитро', subject: 'Дмитро', change: '+300' },
    });
    expect(feedLine(verdict(-400)).params.change).toBe('−400');
    expect(feedLine(verdict(0)).params.change).toBe('0');
  });

  it('names the round that started, or that the host moved to', () => {
    const round = { kind: 'round' as const, number: 2, name: 'FINAL' };

    expect(feedLine({ ...base, who: '', event: 'roundStarted', detail: round })).toEqual({
      key: 'feed.roundStarted',
      params: { who: '', number: 2, name: 'FINAL' },
    });
    expect(feedLine({ ...base, event: 'roundJumped', detail: round }).key).toBe('feed.roundJumped');
  });

  it('says which way the host switched media sound', () => {
    const on: FeedEntry = {
      ...base,
      event: 'mediaSoundChanged',
      detail: { kind: 'switch', on: true },
    };
    const off: FeedEntry = { ...on, detail: { kind: 'switch', on: false } };

    expect(feedLine(on).key).toBe('feed.mediaSoundOn');
    expect(feedLine(off).key).toBe('feed.mediaSoundOff');
  });

  it('says how the host set the false-start lock', () => {
    const on: FeedEntry = {
      ...base,
      event: 'falseStartChanged',
      detail: { kind: 'falseStart', on: true, seconds: 5 },
    };
    const off: FeedEntry = { ...on, detail: { kind: 'falseStart', on: false, seconds: 5 } };

    expect(feedLine(on)).toEqual({
      key: 'feed.falseStartOn',
      params: { who: 'Богдан', seconds: 5 },
    });
    expect(feedLine(off).key).toBe('feed.falseStartOff');
  });

  it('names who struck which final theme', () => {
    const entry: FeedEntry = {
      ...base,
      who: 'Оксана',
      event: 'themeStruck',
      detail: { kind: 'strike', subject: 'Оксана', theme: 'Шоу' },
    };

    expect(feedLine(entry)).toEqual({
      key: 'feed.themeStruck',
      params: { who: 'Оксана', subject: 'Оксана', theme: 'Шоу' },
    });
  });

  it('says a round loaded, or how many of its files would not', () => {
    const loaded: FeedEntry = {
      ...base,
      event: 'preloaded',
      detail: { kind: 'preload', round: 2, failed: 0 },
    };
    const failing: FeedEntry = {
      ...base,
      event: 'preloaded',
      detail: { kind: 'preload', round: 2, failed: 3 },
    };

    expect(feedLine(loaded)).toEqual({
      key: 'feed.preloaded',
      params: { who: 'Богдан', number: 2 },
    });
    expect(feedLine(failing)).toEqual({
      key: 'feed.preloadedFailed',
      params: { who: 'Богдан', number: 2, failed: 3 },
    });
  });

  it('reads a question nobody scored on by how it ended, with who held it and who passed', () => {
    const entry: FeedEntry = {
      id: 'e1',
      at: 0,
      kind: 'event',
      who: '',
      event: 'unscored',
      detail: {
        kind: 'unscored',
        theme: 'Кіно',
        price: 300,
        questionKind: 'simple',
        round: 0,
        ending: 'skipped',
        holder: 'Петро',
        passed: ['Оля', 'Ігор'],
      },
    };
    const detail = entry.detail?.kind === 'unscored' ? entry.detail : null;

    expect(feedLine(entry)).toEqual({
      key: 'feed.unscored.skipped',
      params: { who: '', theme: 'Кіно', price: 300 },
    });
    expect(detail && unscoredExtras(detail)).toEqual([
      { key: 'feed.unscored.holder', params: { name: 'Петро' } },
      { key: 'feed.unscored.passes', params: { names: 'Оля, Ігор' } },
    ]);
  });

  it('says whether the host changed a verdict or only its points', () => {
    const changed = (from: 'right' | null, to: 'right' | 'wrong' | null): string =>
      feedLine({
        ...{ id: 'e1', at: 0, kind: 'event', who: 'Богдан', event: 'verdictChanged' },
        detail: {
          ...{ kind: 'verdictChange', subject: 'Оля', delta: -100 },
          from: { outcome: from },
          to: { outcome: to },
        },
      }).key;

    expect(changed('right', 'wrong')).toBe('feed.verdictChanged');
    expect(changed('right', 'right')).toBe('feed.pointsChanged');
    expect(changed(null, null)).toBe('feed.pointsChanged');
  });
});
