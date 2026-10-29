import { afterEach, describe, expect, it } from 'vitest';
import { countFetched, takeConvertTurn, takeFetchTurn } from './gates.ts';

const MEGABYTE = 1024 * 1024;
const SETTINGS = [
  'SVOYAK_MEDIA_FETCHES_PER_HOUR',
  'SVOYAK_MEDIA_FETCH_MB_PER_HOUR',
  'SVOYAK_MEDIA_FETCH_MB_PER_DAY',
  'SVOYAK_CONVERTS_PER_HOUR',
] as const;

afterEach(() => {
  for (const setting of SETTINGS) delete process.env[setting];
});

function statusOf(turn: ReturnType<typeof takeFetchTurn>): number | 'ok' {
  if (turn.ok) {
    turn.release();
    return 'ok';
  }
  return turn.refusal.status;
}

describe('the media helper’s turns', () => {
  it('gives an address its downloads an hour, then says too many', () => {
    process.env.SVOYAK_MEDIA_FETCHES_PER_HOUR = '2';

    const statuses = [1, 2, 3].map(() => statusOf(takeFetchTurn('10.0.0.1')));

    expect(statuses).toEqual(['ok', 'ok', 429]);
  });

  it('stops an address once its downloads come to its megabytes an hour', () => {
    process.env.SVOYAK_MEDIA_FETCH_MB_PER_HOUR = '10';
    countFetched('10.0.0.2', 11 * MEGABYTE);

    expect([statusOf(takeFetchTurn('10.0.0.2')), statusOf(takeFetchTurn('10.0.0.3'))]).toEqual([
      429,
      'ok',
    ]);
  });

  it('stops everyone once the server’s downloads come to its megabytes a day', () => {
    process.env.SVOYAK_MEDIA_FETCH_MB_PER_DAY = '10';
    countFetched('10.0.0.4', 11 * MEGABYTE);

    expect(statusOf(takeFetchTurn('10.0.0.5'))).toBe(503);
  });

  it('runs a few downloads at once, and asks the next to come back in a moment', () => {
    const held = [1, 2].map(() => takeFetchTurn('10.0.0.6'));

    const next = takeFetchTurn('10.0.0.6');

    expect(next.ok ? null : next.refusal).toMatchObject({ status: 503, retryAfterSeconds: 3 });
    for (const turn of held) if (turn.ok) turn.release();
  });

  it('converts one file at a time for the whole server', () => {
    const first = takeConvertTurn('10.0.0.7');

    const meanwhile = statusOf(takeConvertTurn('10.0.0.8'));
    if (first.ok) first.release();

    expect([meanwhile, statusOf(takeConvertTurn('10.0.0.8'))]).toEqual([503, 'ok']);
  });

  it('gives an address its conversions an hour', () => {
    process.env.SVOYAK_CONVERTS_PER_HOUR = '1';

    const statuses = [1, 2].map(() => statusOf(takeConvertTurn('10.0.0.9')));

    expect(statuses).toEqual(['ok', 429]);
  });
});
