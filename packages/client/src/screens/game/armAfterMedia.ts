import type { OpenQuestion } from '@svoyak/protocol';
import { racesForAnAnswerer } from '@/screens/game/buzzState';

/** Whether the question's media having ended starts the question's clock (D-68): opens the
 *  buzzers on the question's first opening — nothing armed, never armed before — starts
 *  everyone's writing on an everyone-answers question (D-72), or the answer clock of a
 *  floor given without a race — a cat, an auction, a no-risk question (D-95). Never once
 *  decided or paused. Re-arming after a wrong answer stays the host's own press. */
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
  if (!racesForAnAnswerer(open.kind)) {
    return open.race?.winnerSeat != null && open.answerDeadline === null;
  }
  return open.race === null && open.thinkDeadline === null;
}
