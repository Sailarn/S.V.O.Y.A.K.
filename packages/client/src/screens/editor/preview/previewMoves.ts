import { type OpenQuestion, questionClocks, stepsRemain } from '@svoyak/protocol';
import { startFloorClock } from '@svoyak/server/game/handover.ts';
import { showQuestion } from '@svoyak/server/game/pick.ts';
import { armBuzzers } from '@svoyak/server/game/race.ts';
import { nextStep } from '@svoyak/server/game/steps.ts';
import { openWriting } from '@svoyak/server/game/writing.ts';
import type { PreviewGame, PreviewMove } from '@/screens/editor/preview/previewGame';
import { leadInMove } from '@/screens/editor/preview/previewLeadIn';
import { finishQuestion } from '@/screens/editor/preview/previewResults';

/** When the question's timer runs out - its writing's, its answerer's or the buzzers'; null
 *  before it starts. */
function timerEnd(open: OpenQuestion): number | null {
  return open.answerDeadline ?? open.thinkDeadline;
}

function startTimer(game: PreviewGame, open: OpenQuestion, now: number): void {
  const { record, rules } = game;
  const { answerSeconds, thinkSeconds } = questionClocks(open, rules);
  if (open.allAnswer) openWriting(record, answerSeconds, now);
  else if (open.race) startFloorClock(record, answerSeconds, now);
  else armBuzzers(record, thinkSeconds, now);
}

/** What comes next in the question: its card, its lead-in, its next step, its timer, and then
 *  how everybody did, with the answer. Null once the answer is shown. */
export function nextMove(game: PreviewGame, now: number): PreviewMove | null {
  const { record } = game;
  const open = record.open;
  if (!open || open.reveal) return null;
  if (open.announcing) return { afterMs: null, make: (at) => showQuestion(record, at) };

  const leadIn = leadInMove(game, open);
  if (leadIn) return { afterMs: null, make: leadIn };
  if (stepsRemain(open)) {
    const afterMs = open.stepUntil === null ? null : Math.max(0, open.stepUntil - now);
    return { afterMs, make: (at) => nextStep(record, at) };
  }
  const end = timerEnd(open);
  if (end === null) return { afterMs: null, make: (at) => startTimer(game, open, at) };
  return { afterMs: Math.max(0, end - now), make: (at) => finishQuestion(game, open, at) };
}
