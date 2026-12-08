import { describe, expect, it } from 'vitest';
import { timelineOf } from './timeline';

describe('timelineOf', () => {
  it('reads each line as its time, kind and a few words, clocks as time left', () => {
    const log = [
      JSON.stringify({
        at: '2026-12-05T17:10:02.000Z',
        kind: 'move',
        t: 'show_answer',
        role: 'host',
        clocks: { 'open.thinkDeadline': 9000 },
      }),
      'not json',
    ].join('\n');

    expect(timelineOf(log)).toEqual([
      {
        time: '17:10:02',
        kind: 'move',
        text: 't=show_answer role=host · thinkDeadline 9.0 s left',
      },
    ]);
  });
});
