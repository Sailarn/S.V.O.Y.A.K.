import { contentOnScreen, type OpenQuestion, presentationSteps } from '@svoyak/protocol';
import { type ContentItem, contentSteps } from '@svoyak/siq';
import { freshPlayback } from './playback.ts';
import type { GameRecord } from './record.ts';

/** A step the pack gives no `duration` (D-80): a picture stays five seconds, SIGame's own;
 *  text as long as it takes to read at twenty characters a second, never less than five —
 *  ours (D-94), so a line before a clip is read, not flashed. */
const PICTURE_SECONDS = 5;
const READING_CHARACTERS_PER_SECOND = 20;
const SHORTEST_TEXT_STEP_SECONDS = 5;

/** SIGame's time for a choice that is not text (D-93): a second, then the next — and the
 *  least a text choice gets. */
const OPTION_SECONDS = 1;

function readingSeconds(text: string, shortest: number): number {
  return Math.max(shortest, text.length / READING_CHARACTERS_PER_SECOND);
}

/** How long one lettered choice stays the newest before the next appears (D-93): as long
 *  as it takes to read, or a second for a picture. */
function optionSeconds(content: ContentItem[]): number {
  const text = content.find((item) => item.kind === 'text');
  return text ? readingSeconds(text.value, OPTION_SECONDS) : OPTION_SECONDS;
}

/** How long a step stays up before the next, in seconds — null for one that waits for its
 *  own audio or video to end. Its last item decides: that is the one it waits for. */
function stepSeconds(step: ContentItem[]): number | null {
  const last = step.at(-1);
  if (!last) return 0;
  if (last.seconds !== undefined) return last.seconds;
  if (last.kind === 'audio' || last.kind === 'video') return null;
  if (last.kind !== 'text') return PICTURE_SECONDS;
  return readingSeconds(last.value, SHORTEST_TEXT_STEP_SECONDS);
}

/** Enters a step: one of the content's own, or — past them — the next lettered choice
 *  appearing (D-93), the content's last step staying on screen under the choices. */
function enterStep(open: OpenQuestion, step: number, now: number): void {
  const steps = contentSteps(open.prompt);
  const content = step < steps.length;
  const seconds = content
    ? stepSeconds(steps[step] ?? [])
    : optionSeconds(open.options?.[step - steps.length]?.content ?? []);
  const last = step >= presentationSteps(open) - 1;
  open.step = step;
  open.stepStartedAt = now;
  // Each step's clip starts from its beginning, for everyone (D-88); a choice appearing
  // leaves the clip on screen where it is.
  if (content) open.playback = freshPlayback(now);
  open.stepUntil = last || seconds === null ? null : now + seconds * 1000;
}

/** Whether the step on screen is waiting for its own clip to end — nothing moves by the
 *  clock until it has (D-80, D-95). Never true once the choices are coming in (D-93). */
export function waitsForItsClip(open: OpenQuestion): boolean {
  const steps = contentSteps(open.prompt);
  return open.step < steps.length && stepSeconds(steps[open.step] ?? []) === null;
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
  if (open.step >= presentationSteps(open) - 1) return false;
  enterStep(open, open.step + 1, now);
  return true;
}
