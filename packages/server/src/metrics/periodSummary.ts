import type { PackTally, PeriodSummary } from '@svoyak/protocol';
import { devicesSince } from './deviceHistory.ts';
import { historyDb } from './history.ts';
import { placesSince } from './placeHistory.ts';

const MINUTE_MS = 60_000;
/** How many of the most played packs the summary names. */
const PACKS_LISTED = 10;

interface Counts {
  opened: number;
  started: number;
  finished: number;
  averageMs: number | null;
  averagePlayers: number | null;
}

function countsSince(from: number): Counts {
  const row = historyDb()
    .prepare(
      `select
         (select count(*) from games where created_at >= ?1) as opened,
         count(*) as started,
         coalesce(sum(ended_at is not null), 0) as finished,
         avg(case when ended_at is not null then ended_at - started_at end) as averageMs,
         avg(coalesce(peak_players, 0)) as averagePlayers
       from games where started_at >= ?1`,
    )
    .get(from);
  return row as unknown as Counts;
}

function packsSince(from: number): PackTally[] {
  return historyDb()
    .prepare(
      `select pack_name as name, count(*) as games, sum(ended_at is not null) as finished
       from games where started_at >= ? group by pack_name order by games desc, finished desc
       limit ?`,
    )
    .all(from, PACKS_LISTED) as unknown as PackTally[];
}

function rounded(value: number | null, places = 1): number | null {
  if (value === null) return null;
  const scale = 10 ** places;
  return Math.round(value * scale) / scale;
}

/** How the time from `from` on went (D-165), as SIGame's own statistics count it: games
 *  started and finished, how long and how full they were, which packs were chosen. */
export function periodSummary(from: number): PeriodSummary {
  const counts = countsSince(from);
  return {
    opened: counts.opened,
    started: counts.started,
    finished: counts.finished,
    averageMinutes: rounded(counts.averageMs === null ? null : counts.averageMs / MINUTE_MS),
    averagePlayers: rounded(counts.averagePlayers),
    packs: packsSince(from),
    devices: devicesSince(from),
    places: placesSince(from),
  };
}
