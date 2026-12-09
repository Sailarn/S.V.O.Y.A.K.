import {
  type GameRules,
  type OpenQuestion,
  presentationSteps,
  READING_SPEED,
} from '@svoyak/protocol';
import { contentSteps } from '@svoyak/siq';
import { waitsForItsClip } from './steps.ts';

/** Keeps the open question's text reading (SIGame's `PartialText`) in step with the step on
 *  screen: a step with text in it is read out at the room's speed from the moment it came
 *  up, and a timed step stays up at least until it has been. Lettered choices appearing
 *  leave the content's own reading as it was; a step with no text has none. */
export function syncReading(open: OpenQuestion, rules: GameRules): void {
  if (!rules.partialText || open.stepStartedAt === null) return;
  const { reading, step, stepStartedAt } = open;
  if (reading?.step === step && reading.startedAt === stepStartedAt) return;

  const steps = contentSteps(open.prompt);
  if (step >= steps.length) return;
  const text = (steps[step] ?? [])
    .filter((item) => item.kind === 'text')
    .map((item) => item.value)
    .join(' ');
  if (text.trim() === '') {
    delete open.reading;
    return;
  }

  const speed = rules.readingSpeed ?? READING_SPEED.standard;
  const until = stepStartedAt + Math.round((text.length / speed) * 1000);
  open.reading = { step, startedAt: stepStartedAt, until };
  if (open.stepUntil !== null) open.stepUntil = Math.max(open.stepUntil, until);
}

/** Whether the text on screen is still being read out at `now`. */
export function stillReading(open: OpenQuestion, now: number): boolean {
  return open.reading !== undefined && open.reading.until > now;
}

/** When the buzzers open by themselves, the question's text all read out: the last step's
 *  reading end, once nothing else holds them — no clip to wait for, no race already open,
 *  no floor whose clock already runs. Null when nothing is to open. */
export function readingOpensAt(open: OpenQuestion): number | null {
  if (!open.reading || open.reveal || open.announcing) return null;
  if (open.step < presentationSteps(open) - 1 || waitsForItsClip(open)) return null;
  const race = open.race;
  const awaitsGo = race === null || (race.winnerSeat !== null && open.answerDeadline === null);
  return awaitsGo ? open.reading.until : null;
}
