import { describe, expect, it } from 'vitest';
import { clockChanges } from './gameFlow.ts';

describe('clockChanges', () => {
  const now = 10_000;

  it('says a deadline started, with the time it gives', () => {
    const changes = clockChanges({}, { 'open.thinkDeadline': 15_000 }, now);

    expect(changes).toEqual([{ clock: 'open.thinkDeadline', event: 'started', leftMs: 5_000 }]);
  });

  it('tells a deadline cleared early from one that ran out', () => {
    const early = clockChanges({ 'open.thinkDeadline': 15_000 }, {}, now);
    const late = clockChanges({ 'open.thinkDeadline': 9_000 }, {}, now);

    expect(early).toEqual([{ clock: 'open.thinkDeadline', event: 'stopped' }]);
    expect(late).toEqual([{ clock: 'open.thinkDeadline', event: 'ranOut' }]);
  });

  it('says nothing of a clock that stayed as it was', () => {
    expect(clockChanges({ pausedSince: 5 }, { pausedSince: 5 }, now)).toEqual([]);
  });
});
