import type { TextReading } from '@svoyak/protocol';
import { type ContentItem, contentSteps } from '@svoyak/siq';

/** How far through its reading the text is at `now`, 0 to 1. */
export function readingShare(reading: TextReading, now: number): number {
  const length = reading.until - reading.startedAt;
  if (length <= 0) return 1;
  return Math.min(1, Math.max(0, (now - reading.startedAt) / length));
}

/** How many characters of each text item of the reading step have been read at `share` —
 *  a fraction mid-letter, the first item filled before the next begins. Items the step
 *  doesn't read aren't in it: they show whole. */
export function charactersRead(
  prompt: ContentItem[],
  reading: TextReading,
  share: number,
): ReadonlyMap<ContentItem, number> {
  const read = (contentSteps(prompt)[reading.step] ?? []).filter((item) => item.kind === 'text');
  const total = read.reduce((sum, item) => sum + item.value.length, 0);
  let left = total * share;
  const progress = new Map<ContentItem, number>();
  for (const item of read) {
    progress.set(item, Math.min(left, item.value.length));
    left = Math.max(0, left - item.value.length);
  }
  return progress;
}
