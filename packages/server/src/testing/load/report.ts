import type { Screen } from './screen.ts';
import { buzzSettled, media, tally } from './tally.ts';

export function say(line: string): void {
  process.stdout.write(`[load] ${line}\n`);
}

export function between([low, high]: readonly [number, number]): number {
  return low + Math.random() * (high - low);
}

export function percentile(values: number[], share: number): number {
  const sorted = [...values].sort((left, right) => left - right);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0);
}

export function report(startedAt: number, everyone: Screen[]): void {
  const roundTrips = everyone.flatMap((one) => one.roundTrips);
  say(
    `after ${Math.round((Date.now() - startedAt) / 1000)} s: ${tally.questionsPicked} questions picked`,
  );
  say(
    `  round trips: p50 ${percentile(roundTrips, 0.5)} ms, p95 ${percentile(roundTrips, 0.95)} ms, max ${percentile(roundTrips, 1)} ms (${roundTrips.length})`,
  );
  say(
    `  buzz settled: p50 ${percentile(buzzSettled, 0.5)} ms, p95 ${percentile(buzzSettled, 0.95)} ms (${buzzSettled.length})`,
  );
  say(
    `  media: ${media.files} files, ${(media.bytes / 1024 / 1024).toFixed(1)} MB, ${media.failed} failed, p95 ${percentile(media.ms, 0.95)} ms`,
  );
}
