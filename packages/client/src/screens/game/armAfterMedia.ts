import type { OpenQuestion } from '@svoyak/protocol';
import { racesForAnAnswerer } from '@/screens/game/buzzState';

/** How many of the question's own clips it waits for before the buzzers open: audio and
 *  video, except any the pack lets run on (`waitForFinish: false`, SIGame's own flag). */
export function playableCount(prompt: OpenQuestion['prompt']): number {
  return prompt.filter(
    (item) => (item.kind === 'audio' || item.kind === 'video') && item.waitForFinish !== false,
  ).length;
}

/** Whether the question's media having ended opens the buzzers (D-68): only on the
 *  question's first opening — nothing armed, never armed before, not decided, not paused —
 *  and only for a question that races for an answerer at all. Re-arming after a wrong
 *  answer stays the host's own press. */
export function armsAfterMedia(media: {
  open: Pick<OpenQuestion, 'kind' | 'race' | 'reveal' | 'thinkDeadline'>;
  paused: boolean;
}): boolean {
  const { open, paused } = media;
  return (
    !paused &&
    racesForAnAnswerer(open.kind) &&
    open.race === null &&
    open.reveal === null &&
    open.thinkDeadline === null
  );
}
