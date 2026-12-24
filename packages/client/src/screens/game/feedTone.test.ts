import type { FeedDetail, FeedEvent } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { lineTone } from '@/screens/game/feedTone';

const answer = {
  kind: 'verdict',
  subject: 'Оксана',
  seat: 1,
  questionKind: 'simple',
  round: 0,
  before: 0,
  multiplier: 1,
  theme: 'Кіно',
  price: 300,
} as const;

describe('lineTone', () => {
  it('colours points won and lost, the host’s own changes included', () => {
    const score = { kind: 'score', subject: 'Оксана', from: 300 } as const;

    expect(lineTone({ detail: { ...answer, outcome: 'right', delta: 300 } })).toBe('up');
    expect(lineTone({ detail: { ...answer, outcome: 'wrong', delta: 0 } })).toBe('down');
    expect(lineTone({ detail: { ...answer, outcome: 'pass', delta: 0 } })).toBe('quiet');
    expect(lineTone({ event: 'scoreChanged', detail: { ...score, to: 500 } })).toBe('up');
    expect(lineTone({ event: 'scoreChanged', detail: { ...score, to: 100 } })).toBe('down');
  });

  it('draws a line across for the game’s start and every round', () => {
    const events: FeedEvent[] = ['started', 'restarted', 'roundStarted', 'roundJumped'];

    expect(events.map((event) => lineTone({ event }))).toEqual(events.map(() => 'divider'));
  });

  it('calls attention to a pause, somebody dropping, and files that would not load', () => {
    const loaded = (failed: number): FeedDetail => ({ kind: 'preload', round: 1, failed });

    expect(lineTone({ event: 'paused' })).toBe('attention');
    expect(lineTone({ event: 'away' })).toBe('attention');
    expect(lineTone({ event: 'preloaded', detail: loaded(2) })).toBe('attention');
    expect(lineTone({ event: 'preloaded', detail: loaded(0) })).toBe('quiet');
  });

  it('gives an appeal its own colour, and its result right or wrong', () => {
    const detail = { kind: 'appeal', subject: 'Оксана', mine: true } as const;

    expect(lineTone({ event: 'appealStarted', detail })).toBe('appeal');
    expect(lineTone({ event: 'appealAccepted', detail })).toBe('up');
    expect(lineTone({ event: 'appealRejected', detail })).toBe('down');
  });

  it('leaves coming, going back and settings quiet', () => {
    expect(lineTone({ event: 'joined' })).toBe('quiet');
    expect(lineTone({ event: 'back' })).toBe('quiet');
    expect(lineTone({ event: 'resumed' })).toBe('quiet');
    expect(lineTone({ event: 'listedChanged', detail: { kind: 'switch', on: true } })).toBe(
      'quiet',
    );
  });
});
