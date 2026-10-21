import type { MonthSummary } from '@svoyak/protocol';
import { recentDays } from './days.ts';
import { historyDb } from './history.ts';

/** This month and the one before (D-169): the minute history's peaks and averages, the
 *  games, and the day counts' traffic and refusals. */

interface SampleMonth {
  month: string;
  bytesIn: number | null;
  peakConnections: number;
  peakPeople: number;
  peakGames: number;
  averageCpuPercent: number | null;
  peakCpuPercent: number;
  peakMemoryMb: number;
  leastFreeMemoryMb: number | null;
  worstWaitMs: number;
  minutesRecorded: number;
}

interface GameMonth {
  month: string;
  gamesStarted: number;
  gamesFinished: number;
}

const MONTH_OF = (column: string) => `strftime('%Y-%m', ${column} / 1000, 'unixepoch')`;

function monthStart(now: number, back: number): number {
  const date = new Date(now);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - back, 1);
}

function sampleMonths(from: number): SampleMonth[] {
  return historyDb()
    .prepare(
      `select ${MONTH_OF('at')} as month, sum(bytes_in) as bytesIn,
         max(connections) as peakConnections,
         max(coalesce(hosts, 0) + coalesce(players, 0) + coalesce(watchers, 0)) as peakPeople,
         max(playing) as peakGames, round(avg(cpu_percent), 1) as averageCpuPercent,
         max(cpu_percent) as peakCpuPercent, max(server_mb) as peakMemoryMb,
         min(free_mb) as leastFreeMemoryMb, max(wait_max_ms) as worstWaitMs,
         count(*) as minutesRecorded
       from samples where at >= ? group by month`,
    )
    .all(from) as unknown as SampleMonth[];
}

function gameMonths(from: number): GameMonth[] {
  return historyDb()
    .prepare(
      `select ${MONTH_OF('started_at')} as month, count(*) as gamesStarted,
         sum(ended_at is not null) as gamesFinished
       from games where started_at >= ? group by month`,
    )
    .all(from) as unknown as GameMonth[];
}

/** The months from `back` months ago to this one, newest first. */
export function monthSummaries(now = Date.now(), back = 1): MonthSummary[] {
  const from = monthStart(now, back);
  const samples = new Map(sampleMonths(from).map((row) => [row.month, row]));
  const games = new Map(gameMonths(from).map((row) => [row.month, row]));
  const days = recentDays();
  return Array.from({ length: back + 1 }, (_, index) => {
    const month = new Date(monthStart(now, index)).toISOString().slice(0, 7);
    const ofMonth = days.filter(({ day }) => day.startsWith(month));
    const sum = (pick: (counts: (typeof days)[number]['counts']) => number) =>
      ofMonth.reduce((total, { counts }) => total + pick(counts), 0);
    const sampled = samples.get(month);
    const played = games.get(month);
    return {
      month,
      bytesOut: sum((counts) => counts.bytesOut),
      bytesIn: sampled?.bytesIn ?? null,
      peakConnections: Math.max(
        sampled?.peakConnections ?? 0,
        ...ofMonth.map(({ counts }) => counts.peakConnections),
      ),
      peakPeople: sampled?.peakPeople ?? 0,
      peakGames: sampled?.peakGames ?? 0,
      averageCpuPercent: sampled?.averageCpuPercent ?? null,
      peakCpuPercent: sampled?.peakCpuPercent ?? 0,
      peakMemoryMb: sampled?.peakMemoryMb ?? 0,
      leastFreeMemoryMb: sampled?.leastFreeMemoryMb ?? null,
      worstWaitMs: sampled?.worstWaitMs ?? 0,
      roomsOpened: sum((counts) => counts.roomsOpened),
      gamesStarted: played?.gamesStarted ?? 0,
      gamesFinished: played?.gamesFinished ?? 0,
      refused: sum((counts) => counts.refused),
      minutesRecorded: sampled?.minutesRecorded ?? 0,
    };
  });
}
