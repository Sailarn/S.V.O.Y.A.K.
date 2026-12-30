import type { ContentItem } from '@svoyak/siq';

/** The longest answer, in characters, that still reads as a line or so in the largest type. */
const SHORT = 30;

/** The answer's own words, as big as their length allows (D-94): a few words read across the
 *  room, a sentence still fits beside its clip. */
export function answerTextSize(length: number): string {
  if (length <= SHORT) return 'text-far-lg';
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

/** Whether the right answer shares the stage with its clip or picture rather than standing
 *  above it: one short answer is a line, and the clip keeps the rest; a sentence, or several
 *  answers, would leave it nothing. */
export function sharesTheStage(right: string[]): boolean {
  return right.length > 1 || right.some((answer) => answer.length > SHORT);
}
