import { describe, expect, it } from 'vitest';
import { summarize } from './summary.ts';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const MAC_CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

function log(...lines: Array<Record<string, unknown>>): string {
  return lines
    .map((line) => JSON.stringify({ at: '2026-10-21T20:00:00.000Z', ...line }))
    .join('\n');
}

const OKSANA = { role: 'player', name: 'Оксана', seat: 1, browser: 'b1' };

describe('summarize', () => {
  it('counts a screen’s joins and drops across its reconnects', () => {
    const summary = summarize(
      log(
        { kind: 'connection', event: 'joined', agent: IPHONE, ...OKSANA },
        { kind: 'connection', event: 'closed', code: 1006, ...OKSANA },
        { kind: 'connection', event: 'joined', agent: IPHONE, ...OKSANA },
        { kind: 'connection', event: 'closed', code: 1001, ...OKSANA },
      ),
    );

    expect(summary.screens).toHaveLength(1);
    expect(summary.screens[0]).toMatchObject({ joins: 2, drops: 1, device: 'iPhone · app' });
    expect(summary.problems.map((problem) => problem.what)).toEqual([
      'connection dropped (code 1006)',
    ]);
  });

  it('keeps a player who renamed as one screen, under the name they go by now', () => {
    const summary = summarize(
      log(
        { kind: 'connection', event: 'joined', agent: IPHONE, player: 'p1', ...OKSANA },
        { kind: 'pass', player: 'p1', ...OKSANA, name: 'Ксеня' },
        { kind: 'connection', event: 'closed', code: 1001, player: 'p1', ...OKSANA, name: 'Ксеня' },
      ),
    );

    expect(summary.screens).toHaveLength(1);
    expect(summary.screens[0]).toMatchObject({ name: 'Ксеня', joins: 1 });
  });

  it('puts the media a browser fetched on its screen, and a failed file on the timeline', () => {
    const summary = summarize(
      log(
        { kind: 'connection', event: 'joined', agent: MAC_CHROME, ...OKSANA },
        {
          kind: 'media',
          browser: 'b1',
          file: 'a.jpg',
          status: 200,
          bytes: 1048576,
          finished: true,
        },
        { kind: 'media', browser: 'b1', file: 'b.mp4', status: 404, bytes: 0, finished: true },
      ),
    );

    expect(summary.screens[0]?.media).toEqual({ files: 2, megabytes: 1, unfinished: 0, failed: 1 });
    expect(summary.problems[0]).toMatchObject({ who: 'Оксана', what: 'b.mp4 answered 404' });
  });

  it('notes slow round trips, long offline spells and media that could not play', () => {
    const summary = summarize(
      log(
        { kind: 'screen', report: 'rtt', minMs: 40, averageMs: 60, maxMs: 900, ...OKSANA },
        { kind: 'screen', report: 'reconnected', offlineMs: 8000, ...OKSANA },
        { kind: 'screen', report: 'mediaError', file: 'c.mp3', ...OKSANA },
      ),
    );

    expect(summary.screens[0]?.roundTrip).toEqual({ minMs: 40, averageMs: 60, maxMs: 900 });
    expect(summary.problems.map((problem) => problem.what)).toEqual([
      'round trip up to 900 ms',
      'offline 8 s, then back',
      'c.mp3 could not play',
    ]);
  });

  it('skips a line cut short by a crash', () => {
    expect(summarize('{"kind":"conn').lines).toBe(0);
  });
});
