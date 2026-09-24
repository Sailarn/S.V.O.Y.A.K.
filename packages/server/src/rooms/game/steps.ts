import { contentOnScreen, type OpenQuestion } from '@svoyak/protocol';
import { type ContentItem, contentSteps } from '@svoyak/siq';
import { freshPlayback } from './playback.ts';
import type { GameRecord } from './record.ts';

/** SIGame's own defaults for a step the pack gives no `duration` (D-80): a picture stays
 *  five seconds, text as long as it takes to read at twenty characters a second — never
 *  less than a second. */
const PICTURE_SECONDS = 5;
const READING_CHARACTERS_PER_SECOND = 20;
const SHORTEST_READING_SECONDS = 1;

/** How long a step stays up before the next, in seconds — null for one that waits for its
 *  own audio or video to end. Its last item decides: that is the one it waits for. */
function stepSeconds(step: ContentItem[]): number | null {
  const last = step.at(-1);
  if (!last) return 0;
  if (last.seconds !== undefined) return last.seconds;
  if (last.kind === 'audio' || last.kind === 'video') return null;
  if (last.kind !== 'text') return PICTURE_SECONDS;
  return Math.max(SHORTEST_READING_SECONDS, last.value.length / READING_CHARACTERS_PER_SECOND);
}

function enterStep(open: OpenQuestion, step: number, now: number): void {
  const steps = contentSteps(open.prompt);
  const seconds = stepSeconds(steps[step] ?? []);
  const last = step >= steps.length - 1;
  open.step = step;
  open.stepStartedAt = now;
  // Each step's clip starts from its beginning, for everyone (D-88).
  open.playback = freshPlayback(now);
  open.stepUntil = last || seconds === null ? null : now + seconds * 1000;
}

/** Starts the question's first step the moment its content is on the table's screen — after
 *  the announcement, a hand-over, an auction or the stakes. Says whether it did. */
export function startSteps(game: GameRecord, now = Date.now()): boolean {
  const open = game.open;
  if (!open || open.reveal || open.stepStartedAt !== null || !contentOnScreen(open)) return false;
  enterStep(open, 0, now);
  return true;
}

/** Moves on to the next step of the content — its time is up, its media ended, or the host
 *  said so. Refuses on the last step, before the content is up, and once decided. */
export function nextStep(game: GameRecord, now = Date.now()): boolean {
  const open = game.open;
  if (!open || open.reveal || open.stepStartedAt === null) return false;
  if (open.step >= contentSteps(open.prompt).length - 1) return false;
  enterStep(open, open.step + 1, now);
  return true;
}
