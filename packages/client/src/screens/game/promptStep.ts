import { type ContentItem, contentSteps } from '@svoyak/siq';

/** One content item on screen, with its place in the question's own content — a stable
 *  key, since the pack's order never changes. */
export interface PlacedItem {
  item: ContentItem;
  index: number;
}

const isVisual = (item: ContentItem) => item.kind !== 'audio';
/** What may stay on screen under a later step: a still, never a clip that would play again. */
const isStill = (item: ContentItem) => item.kind !== 'audio' && item.kind !== 'video';

/** What the table sees at a step of the question's content (D-80): that step's items, in
 *  place of the step before — except that a step with nothing to look at (audio alone)
 *  plays over the last picture or text, the way SIGame keeps it on screen. */
export function stepOnScreen(prompt: ContentItem[], step: number): PlacedItem[] {
  const placed = contentSteps(prompt);
  let offset = 0;
  const numbered = placed.map((group) =>
    group.map((item) => {
      const entry = { item, index: offset };
      offset += 1;
      return entry;
    }),
  );
  const current = numbered[Math.min(step, numbered.length - 1)] ?? [];
  if (current.some((entry) => isVisual(entry.item))) return current;

  const behind = numbered
    .slice(0, step)
    .reverse()
    .find((group) => group.some((entry) => isStill(entry.item)));
  return [...(behind?.filter((entry) => isStill(entry.item)) ?? []), ...current];
}

/** Whether the step on screen waits for a clip of its own to end — what opens the buzzers,
 *  or everyone's writing, by itself (D-68), so the host's panel can say so. */
export function waitsForClip(prompt: ContentItem[], step: number): boolean {
  return stepOnScreen(prompt, step).some(
    ({ item }) => (item.kind === 'audio' || item.kind === 'video') && item.waitForFinish,
  );
}
