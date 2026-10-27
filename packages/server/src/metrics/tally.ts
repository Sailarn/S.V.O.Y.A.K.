import type { Tally } from '@svoyak/protocol';

/** Counts by name, largest first. */
export function tallied(counts: Map<string, number>): Tally[] {
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((left, right) => right.count - left.count);
}

/** Adds `count` to `name`'s running total. */
export function add(counts: Map<string, number>, name: string, count: number): void {
  counts.set(name, (counts.get(name) ?? 0) + count);
}
