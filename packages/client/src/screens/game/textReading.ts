import type { TextReading } from '@svoyak/protocol';
import { type ContentItem, contentSteps } from '@svoyak/siq';

/** How far through its reading the text is at `now`, 0 to 1. */
export function readingShare(reading: TextReading, now: number): number {
  const length = reading.until - reading.startedAt;
  if (length <= 0) return 1;
  return Math.min(1, Math.max(0, (now - reading.startedAt) / length));
}

/** The prompt as far as it has been read: the reading step's text items cut to their share
 *  of the characters, in order — the first filled before the next begins. Everything else
 *  as it is. */
export function promptAsRead(
  prompt: ContentItem[],
  reading: TextReading,
  share: number,
): ContentItem[] {
  if (share >= 1) return prompt;
  const read = new Set(
    (contentSteps(prompt)[reading.step] ?? []).filter((item) => item.kind === 'text'),
  );
  const total = [...read].reduce((sum, item) => sum + item.value.length, 0);
  let left = Math.floor(total * share);
  return prompt.map((item) => {
    if (!read.has(item)) return item;
    const shown = item.value.slice(0, left);
    left = Math.max(0, left - item.value.length);
    return { ...item, value: shown };
  });
}
