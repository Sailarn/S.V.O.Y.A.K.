import { type OpenQuestion, questionClocks, stepsRemain } from '@svoyak/protocol';
import { placeEmptyStakes, placeForcedOpening } from '@svoyak/server/game/forcedMoves.ts';
import { startFloorClock } from '@svoyak/server/game/handover.ts';
import { showQuestion } from '@svoyak/server/game/pick.ts';
import { recordPresses } from '@svoyak/server/game/presses.ts';
import { armBuzzers, isOut, resolveRace } from '@svoyak/server/game/race.ts';
import { nextStep } from '@svoyak/server/game/steps.ts';
import { openWriting, submitAnswer } from '@svoyak/server/game/writing.ts';
import { writtenAnswer } from '@/screens/editor/preview/previewAnswers';
import {
  byHost,
  byPlayer,
  PICKER,
  PREVIEW_SEATS,
  type PreviewGame,
  type PreviewMove,
  RIVAL,
} from '@/screens/editor/preview/previewGame';
import { leadInMove } from '@/screens/editor/preview/previewLeadIn';
import { answerFloor, answersRight, judgeEveryone } from '@/screens/editor/preview/previewVerdicts';
import { racesForAnAnswerer } from '@/screens/game/buzzState';

/** How long after the buzzers open each player presses, in milliseconds. */
const PRESSES: readonly { seat: number; ms: number }[] = [
  { seat: RIVAL, ms: 420 },
  { seat: PICKER, ms: 610 },
];

function show({ record, scores }: PreviewGame, now: number): void {
  showQuestion(record, now);
  placeForcedOpening(record, scores, now);
  placeEmptyStakes(record, scores);
}

function press({ record, rules }: PreviewGame, open: OpenQuestion, now: number): void {
  const openedAt = open.race?.openedAt ?? now;
  const buzzes = new Map(
    PRESSES.filter(({ seat }) => !isOut(open, seat)).map(({ seat, ms }) => [seat, openedAt + ms]),
  );
  recordPresses(open, buzzes);
  resolveRace(record, buzzes, questionClocks(open, rules).winnerSeconds, now);
}

/** Everybody writes, one after another, and then the host judges them all at once. */
function everyoneMove(game: PreviewGame, open: OpenQuestion): PreviewMove {
  const { record, question, rules } = game;
  if (open.answerDeadline === null) {
    return byHost((now) => openWriting(record, questionClocks(open, rules).answerSeconds, now));
  }
  const writer = PREVIEW_SEATS.find((seat) => open.answers[seat] === undefined);
  if (writer === undefined) return byHost((now) => judgeEveryone(game, open, now));
  const text = writtenAnswer(open, question, answersRight(writer));
  return byPlayer((now) => submitAnswer(record, { seat: writer, text, now }));
}

/** The race for the buzzer, and the answer of whoever holds the floor. */
function floorMove(game: PreviewGame, open: OpenQuestion): PreviewMove {
  const { record, rules } = game;
  const clocks = questionClocks(open, rules);
  if (open.race === null) return byHost((now) => armBuzzers(record, clocks.thinkSeconds, now));
  if (open.race.winnerSeat === null) return byPlayer((now) => press(game, open, now));
  if (open.answerDeadline === null) {
    return byHost((now) => startFloorClock(record, clocks.answerSeconds, now));
  }
  // Raced for, the first try is wrong, so the table sees the buzzers open again.
  const correct = !racesForAnAnswerer(open.kind) || open.lockedOut.length > 0;
  return byHost((now) => answerFloor(game, correct, now));
}

/** What happens next at the preview's table, by the game's own rules; null once the answer is
 *  shown. */
export function nextMove(game: PreviewGame, now: number): PreviewMove | null {
  const { record } = game;
  const open = record.open;
  if (!open || open.reveal) return null;
  if (open.announcing) return byHost((now) => show(game, now));

  const leadIn = leadInMove(game, open);
  if (leadIn) return leadIn;
  if (stepsRemain(open)) {
    const afterMs = open.stepUntil === null ? null : Math.max(0, open.stepUntil - now);
    return { afterMs, make: (at) => nextStep(record, at) };
  }
  return open.allAnswer ? everyoneMove(game, open) : floorMove(game, open);
}
