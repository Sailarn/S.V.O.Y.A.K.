import type { OpenQuestion } from '@svoyak/protocol';
import { type ContentItem, contentSteps, runsOn } from '@svoyak/siq';

/** One content item on screen, with its place in the question's own content — a stable
 *  key, since the pack's order never changes. */
export interface PlacedItem {
  item: ContentItem;
  index: number;
}

const isVisual = (item: ContentItem) => item.kind !== 'audio';
/** What may stay on screen under a later step: a still, never a clip that would play again. */
const isStill = (item: ContentItem) => item.kind !== 'audio' && item.kind !== 'video';

/** The content's steps, each item numbered by its place in the whole content. */
export function numberedSteps(prompt: ContentItem[]): PlacedItem[][] {
  let offset = 0;
  return contentSteps(prompt).map((group) =>
    group.map((item) => {
      const entry = { item, index: offset };
      offset += 1;
      return entry;
    }),
  );
}

/** A line the host says (`replic`), not something the screen shows — SIGame's own
 *  placement. */
export const isHostLine = (item: ContentItem) =>
  item.kind === 'text' && item.placement === 'replic';

/** Whether the question keeps its host's line beside what the screen shows (D-95): it has
 *  one, and something to look at besides — a clip or a picture the line leads into. */
export function lineBeside(prompt: ContentItem[]): boolean {
  return (
    prompt.some(isHostLine) && prompt.some((item) => item.kind === 'image' || item.kind === 'video')
  );
}

/** The host's line standing at a step (D-95): the latest one said so far. */
export function lineAt(prompt: ContentItem[], step: number): PlacedItem | null {
  const said = numberedSteps(prompt)
    .slice(0, step + 1)
    .flat()
    .filter((entry) => isHostLine(entry.item));
  return said.at(-1) ?? null;
}

/** What the table sees at a step of the question's content (D-80): that step's items, in
 *  place of the step before — except that a step with nothing to look at (audio alone)
 *  plays over the last picture or text, the way SIGame keeps it on screen. */
export function stepOnScreen(prompt: ContentItem[], step: number): PlacedItem[] {
  const numbered = numberedSteps(prompt);
  // Background audio is not the step's: it plays under the steps on a player of its own.
  const current = (numbered[Math.min(step, numbered.length - 1)] ?? []).filter(
    (entry) => !runsOn(entry.item),
  );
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
  // Past the content's own steps, the choices are appearing (D-93): its clip is done.
  if (step >= contentSteps(prompt).length) return false;
  return stepOnScreen(prompt, step).some(
    ({ item }) => (item.kind === 'audio' || item.kind === 'video') && item.waitForFinish,
  );
}

/** How many slides a question looked back at takes (D-98): one a step of its content, and
 *  one for its lettered choices. One slide needs no carousel at all. */
export function lookBackSlides(question: Pick<OpenQuestion, 'prompt' | 'options'>): number {
  return numberedSteps(question.prompt).length + (question.options ? 1 : 0);
}
