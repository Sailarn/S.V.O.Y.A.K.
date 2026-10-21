import type { SigameDay, SigameStats, Tally } from '@svoyak/protocol';
import { historyDb } from './history.ts';

/** SIGame's own numbers (D-171), from the public statistics service it runs: games a day and
 *  their length, and the packs played most — to see our server beside the one we follow.
 *  Fetched in the background at most hourly; a day that is over is fetched once. */

const STATS_API = 'https://vladimirkhil.com/sistatistics/api/v1/games';
const PLATFORM = 'GameServer';
const DAYS_SHOWN = 14;
const PACK_DAYS = 7;
const PACKS_SHOWN = 10;
const REFRESH_MS = 60 * 60 * 1000;
const TIMEOUT_MS = 15_000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTES_PER_DAY = 24 * 60;
const MINUTES_PER_HOUR = 60;
const SECONDS_PER_MINUTE = 60;

/** Days already over: they never change, so they are fetched once. */
const finishedDays = new Map<string, { games: number; minutes: number }>();
let today: { day: string; games: number; minutes: number } | null = null;
let packs: Tally[] = [];
let fetchedAt: number | null = null;
let fetching = false;

/** .NET's TimeSpan text — "180.10:39:41.03", days first when there are any. */
const TIME_SPAN = /^(?:(\d+)\.)?(\d+):(\d+):(\d+(?:\.\d+)?)$/;

/** A .NET time span in minutes; 0 for text that is not one. */
export function timeSpanMinutes(text: string): number {
  const [, days = '0', hours = '0', minutes = '0', seconds = '0'] = TIME_SPAN.exec(text) ?? [];
  return (
    Number(days) * MINUTES_PER_DAY +
    Number(hours) * MINUTES_PER_HOUR +
    Number(minutes) +
    Number(seconds) / SECONDS_PER_MINUTE
  );
}

function dayKey(at: number): string {
  return new Date(at).toISOString().slice(0, 10);
}

function span(from: number, to: number): string {
  const query = new URLSearchParams({
    platform: PLATFORM,
    from: new Date(from).toISOString(),
    to: new Date(to).toISOString(),
  });
  return query.toString();
}

async function getJson<T>(path: string, query: string): Promise<T> {
  const response = await fetch(`${STATS_API}/${path}?${query}`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(String(response.status));
  return (await response.json()) as T;
}

async function dayOf(start: number): Promise<{ games: number; minutes: number }> {
  const stats = await getJson<{ gameCount: number; totalDuration: string }>(
    'stats',
    span(start, start + DAY_MS),
  );
  return { games: stats.gameCount, minutes: timeSpanMinutes(stats.totalDuration) };
}

async function refresh(now: number): Promise<void> {
  fetching = true;
  try {
    const midnight = Math.floor(now / DAY_MS) * DAY_MS;
    for (let back = DAYS_SHOWN - 1; back >= 1; back -= 1) {
      const start = midnight - back * DAY_MS;
      if (!finishedDays.has(dayKey(start))) finishedDays.set(dayKey(start), await dayOf(start));
    }
    today = { day: dayKey(midnight), ...(await dayOf(midnight)) };
    const top = await getJson<{
      packages: Array<{ package: { name: string }; gameCount: number }>;
    }>('packages', `${span(midnight - PACK_DAYS * DAY_MS, now)}&count=${PACKS_SHOWN}`);
    packs = top.packages.map((each) => ({ name: each.package.name, count: each.gameCount }));
    fetchedAt = now;
  } catch {
    // SIGame's service is out of reach: what was fetched stays, and the next hour tries again.
  } finally {
    fetching = false;
  }
}

/** Games started on our server per UTC day, from `from` on. */
function ourGamesByDay(from: number): Map<string, number> {
  const rows = historyDb()
    .prepare(
      `select strftime('%Y-%m-%d', started_at / 1000, 'unixepoch') as day, count(*) as games
       from games where started_at >= ? group by day`,
    )
    .all(from) as Array<{ day: string; games: number }>;
  return new Map(rows.map((row) => [row.day, row.games]));
}

/** What is known of SIGame now; asking starts the next fetch once the last is an hour old. */
export function sigameStats(now = Date.now()): SigameStats {
  if (!fetching && (fetchedAt === null || now - fetchedAt >= REFRESH_MS)) void refresh(now);
  const known = [...finishedDays].map(([day, counts]) => ({ day, ...counts }));
  if (today) known.push(today);
  const shown = known.sort((left, right) => left.day.localeCompare(right.day)).slice(-DAYS_SHOWN);
  const ours = ourGamesByDay(Date.parse(shown[0]?.day ?? dayKey(now)));
  const days: SigameDay[] = shown.map(({ day, games, minutes }) => ({
    day,
    games,
    averageMinutes: games > 0 ? Math.round(minutes / games) : null,
    ours: ours.get(day) ?? 0,
  }));
  return { days, packs, fetchedAt };
}
