import type { OpenQuestion } from '@svoyak/protocol';
import { racesForAnAnswerer } from '@/screens/game/buzzState';

/** How many of the question's own clips it waits for before the buzzers open: audio and
 *  video, except any the pack lets run on (`waitForFinish: false`, SIGame's own flag). */
export function playableCount(prompt: OpenQuestion['prompt']): number {
  return prompt.filter(
    (item) => (item.kind === 'audio' || item.kind === 'video') && item.waitForFinish !== false,
  ).length;
}

/** Whether the question's media having ended starts the question's clock (D-68): opens the
 *  buzzers on the question's first opening — nothing armed, never armed before — or starts
 *  everyone's writing on an everyone-answers question (D-72). Never once decided or paused.
 *  Re-arming after a wrong answer stays the host's own press. */
export function armsAfterMedia(media: {
  open: Pick<
    OpenQuestion,
    'kind' | 'race' | 'reveal' | 'thinkDeadline' | 'allAnswer' | 'answerDeadline'
  >;
  paused: boolean;
}): boolean {
  const { open, paused } = media;
  if (paused || open.reveal !== null) return false;
  if (open.allAnswer) return open.answerDeadline === null;
  return racesForAnAnswerer(open.kind) && open.race === null && open.thinkDeadline === null;
}
