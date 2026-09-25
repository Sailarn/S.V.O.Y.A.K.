import type { ContentItem } from '@svoyak/siq';

/** The answer's own words, as big as their length allows (D-94): a few words read across the
 *  room, a sentence still fits beside its clip. */
export function answerTextSize(length: number): string {
  if (length <= 30) return 'text-far-lg';
  if (length <= 90) return 'text-far-md';
  return 'text-far-sm';
}

/** A "complicated" answer's content, parted into its words and everything else (D-94). */
export function partAnswer(content: ContentItem[]): { words: ContentItem[]; media: ContentItem[] } {
  return {
    words: content.filter((item) => item.kind === 'text'),
    media: content.filter((item) => item.kind !== 'text'),
  };
}
