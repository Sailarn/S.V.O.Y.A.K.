import type { OpenQuestion } from '@svoyak/protocol';
import { racesForAnAnswerer } from '@/screens/game/buzzState';

/** Whether a question's media must stand still right now. Everything stops while the host
 *  has the game paused. The question's own media also stops while somebody who won the
 *  buzzer is answering — nobody should have to shout over a clip — and gives way to the
 *  answer's media once the answer is revealed. A hand-over, an auction or everyone
 *  answering at once never holds it: there the answerer has the floor from the start. */
export function mediaHeld(media: {
  open: Pick<OpenQuestion, 'kind' | 'race' | 'reveal'>;
  paused: boolean;
  part: 'question' | 'answer';
}): boolean {
  const { open, paused, part } = media;
  if (paused) return true;
  if (part === 'answer') return false;
  if (open.reveal) return true;
  return racesForAnAnswerer(open.kind) && open.race?.winnerSeat != null;
}
