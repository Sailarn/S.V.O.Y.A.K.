import { HISTORY_RANGES, type HistoryRange } from '@svoyak/protocol';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const DEFAULT_RANGE: HistoryRange = 'day';

/** Each range's span, and the bucket its chart's points are gathered into. */
const RANGES: Record<HistoryRange, { spanMs: number; bucketMs: number }> = {
  hour: { spanMs: HOUR_MS, bucketMs: MINUTE_MS },
  day: { spanMs: DAY_MS, bucketMs: 10 * MINUTE_MS },
  week: { spanMs: 7 * DAY_MS, bucketMs: HOUR_MS },
  month: { spanMs: 30 * DAY_MS, bucketMs: 6 * HOUR_MS },
};

function isRange(value: string | null): value is HistoryRange {
  return HISTORY_RANGES.some((range) => range === value);
}

/** The range a request's `?range=` names; a day when it names none it knows. */
export function rangeOf(url: URL): { spanMs: number; bucketMs: number } {
  const asked = url.searchParams.get('range');
  return RANGES[isRange(asked) ? asked : DEFAULT_RANGE];
}
