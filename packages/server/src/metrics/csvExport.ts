import { recentGames } from './gameHistory.ts';
import { historyDb } from './history.ts';

/** The history as CSV (D-169), to keep or to look at in a spreadsheet. */

const EVERY_GAME = 1_000_000;
const NEEDS_QUOTES = /[",\n]/;

function cell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return NEEDS_QUOTES.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Rows as CSV, the first row's keys as its header. */
export function toCsv(rows: Array<Record<string, unknown>>): string {
  const first = rows[0];
  if (!first) return '';
  const columns = Object.keys(first);
  const lines = rows.map((row) => columns.map((column) => cell(row[column])).join(','));
  return `${[columns.join(','), ...lines].join('\n')}\n`;
}

/** Every recorded minute from `from` on, its time in ISO form. */
export function samplesCsv(from: number): string {
  const rows = historyDb()
    .prepare('select * from samples where at >= ? order by at')
    .all(from) as Array<Record<string, unknown>>;
  return toCsv(rows.map((row) => ({ ...row, at: new Date(Number(row.at)).toISOString() })));
}

export function gamesCsv(): string {
  return toCsv(recentGames(EVERY_GAME) as unknown as Array<Record<string, unknown>>);
}
