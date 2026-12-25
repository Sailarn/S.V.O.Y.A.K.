import {
  answererPrice,
  checkManifest,
  type FromModule,
  MODULE_MANIFEST_FILE,
  type OpenModule,
  resultProblem,
} from '@svoyak/protocol';
import { moduleFolder } from '@svoyak/siq';
import type { WebSocket } from 'ws';
import { readPackFile } from '../../packs/serve.ts';
import { keepRecap } from '../finishedQuestion.ts';
import { giveUpQuestion } from '../game/verdict.ts';
import { scoreModule } from '../moduleScores.ts';
import { type RoomRecord, takenSeats } from '../room.ts';
import { forgetWithRoom } from '../store.ts';
import { endModule, liveModule, toBrain } from './moduleClock.ts';
import { commit, packOf, senderOf } from './session.ts';

// How a live module cell ends (D-153): the brain's result becomes the host's proposal, or the
// host ends it and the brain has a moment to finish; then the host accepts or declines.

/** How long the brain has to finish after the host's «Завершити модуль» (§2). */
const END_MS = 3_000;
/** The most a seat may win or lose in a module cell, as a multiple of its price, for a module
 *  whose manifest can't be read: the most any manifest may say. */
const MAX_SCORE_TIMES_PRICE = 100;
/** Far past any real manifest — a few kilobytes of names and forms. A bigger one is a zip bomb,
 *  and is read as no limits of its own. */
const MAX_MANIFEST_BYTES = 1024 * 1024;

/** The wait after «Завершити модуль», by room. */
const endWatches = new Map<string, ReturnType<typeof setTimeout>>();
forgetWithRoom(endWatches, clearTimeout);

/** What the open cell plays for: its price on the board, or the bid or the cat's price its
 *  question type settled on before the module began (D-193). */
function priceOf(room: RoomRecord): number {
  const game = room.game;
  const open = game?.open;
  if (!game || !open) return 0;
  const board =
    game.rounds[game.roundIndex]?.themes[open.themeIndex]?.questions[open.questionIndex]?.price ??
    0;
  return answererPrice(open, board);
}

/** The open cell's theme, for its lines in the feed. */
function themeOf(room: RoomRecord): string {
  const game = room.game;
  const open = game?.open;
  return (open && game?.rounds[game.roundIndex]?.themes[open.themeIndex]?.name) || '';
}

/** The module's own limit on a seat's score (its manifest's `limits.maxScore`), read from the
 *  pack. */
async function maxScoreOf(room: RoomRecord, ref: string): Promise<number> {
  const bytes = await readPackFile(
    room.packId,
    `${moduleFolder(ref)}${MODULE_MANIFEST_FILE}`,
    MAX_MANIFEST_BYTES,
  );
  const checked = bytes ? checkManifest(bytes.toString('utf8')) : null;
  return checked?.ok ? checked.manifest.limits.maxScore : MAX_SCORE_TIMES_PRICE;
}

/** The brain's result, checked as «Тест модуля» checks it — against its module's own limits,
 *  once they are read — becomes the host's proposal. One that breaks them proposes nothing. */
export async function proposeResult(
  room: RoomRecord,
  module: OpenModule,
  message: Extract<FromModule, { t: 'finish' }>,
): Promise<void> {
  const maxScore = await maxScoreOf(room, module.ref);
  if (liveModule(room) !== module || module.proposal) return;
  const seats = [...takenSeats(room)];
  const problem = resultProblem(message, { seats, price: priceOf(room), maxScore });
  const scores = problem
    ? []
    : message.scores.map(({ seat, delta, note }) => ({
        seat,
        delta,
        ...(note === undefined ? {} : { note }),
      }));
  if (room.game) keepRecap(room.game, message.recap);
  endModule(room, module, { scores, summary: message.summary });
  clearTimeout(endWatches.get(room.roomId));
  endWatches.delete(room.roomId);
  commit(room);
}

/** The host's «Завершити модуль»: the brain is asked to finish; one that doesn't within
 *  3 seconds ends with nothing proposed, and the host scores by hand. */
export function handleModuleEnd(socket: WebSocket): void {
  const sender = senderOf(socket, 'host');
  const room = sender?.room;
  const module = room ? liveModule(room) : null;
  if (!room || !module || module.proposal || endWatches.has(room.roomId)) return;

  toBrain(room, { t: 'endRequested' });
  const watch = setTimeout(() => {
    endWatches.delete(room.roomId);
    const still = liveModule(room);
    if (!still || still.proposal) return;
    if (room.game) keepRecap(room.game, undefined);
    endModule(room, still, { scores: [], summary: '' });
    commit(room);
  }, END_MS);
  watch.unref?.();
  endWatches.set(room.roomId, watch);
}

/** The seat that won the most in a module's result; none when nobody won anything. */
function winnerOf(scores: { seat: number; delta: number }[]): number | null {
  const best = scores.reduce<{ seat: number; delta: number } | null>(
    (top, score) => (score.delta > (top?.delta ?? 0) ? score : top),
    null,
  );
  return best?.seat ?? null;
}

/** The host accepts the module's proposal — the scores move, the feed says so with each
 *  score's own note, and whoever won picks next — or declines it; either way the cell is spent
 *  and the answer shown, for «Далі» to go back to the board. */
export async function handleModuleSettle(socket: WebSocket, accept: boolean): Promise<void> {
  const sender = senderOf(socket, 'host');
  const room = sender?.room;
  const module = room ? liveModule(room) : null;
  if (!sender || !room?.game || !module?.proposal) return;
  const pack = await packOf(room);
  if (!pack || !room.game || liveModule(room) !== module) return;

  const { scores, summary } = module.proposal;
  const questionKind = room.game.open?.kind;
  const cell = {
    theme: themeOf(room),
    price: priceOf(room),
    ...(questionKind ? { questionKind } : {}),
  };
  for (const { seat, delta, note: scoreNote } of accept ? scores : []) {
    const reason = scoreNote ?? summary;
    scoreModule(room, { seat, delta, ...cell, ...(reason ? { reason } : {}) });
  }
  const winner = accept ? winnerOf(scores) : null;
  // Whoever won the cell picks next, as on any question (D-192).
  if (winner !== null && !room.game.turnTaking) room.game.pickerSeat = winner;
  giveUpQuestion(room.game, pack);
  commit(room);
}
