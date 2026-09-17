import type { BoardRound, GameView, OpenQuestion } from '@svoyak/protocol';
import type { Pack, Question } from '@svoyak/siq';

/** The game, held on the server as one actor per room. It is written into the room record
 *  and persisted the same way (`store.ts`), so it survives a restart exactly like the
 *  room around it — the client is never the one holding the truth. */
export interface GameRecord {
  rounds: BoardRound[];
  roundIndex: number;
  pickerSeat: number | null;
  open: OpenQuestion | null;
}

/** The board, as everyone at the table will see it: prices and which cells are still
 *  unplayed, never the questions themselves (those are read from the pack again, when a
 *  cell is picked — a later step). Nothing here is derived from who is sitting where. */
export function boardFrom(pack: Pack): BoardRound[] {
  return pack.rounds.map((round) => ({
    name: round.name,
    kind: round.kind,
    themes: round.themes.map((theme) => ({
      name: theme.name,
      questions: theme.questions.map((question) => ({ price: question.price, played: false })),
    })),
  }));
}

/** Whose turn it is when nobody has picked anything yet: the lowest-numbered occupied
 *  seat. Once a question can be answered, "whoever answered picks next" takes over — this
 *  rule only ever fires once, at the start of the game. */
function firstPicker(seatedSeats: number[]): number | null {
  return seatedSeats.length === 0 ? null : Math.min(...seatedSeats);
}

/** Builds the game the moment the host starts it. Called once; nothing here reruns for a
 *  room that is already playing. */
export function startGameRecord(pack: Pack, seatedSeats: number[]): GameRecord {
  return {
    rounds: boardFrom(pack),
    roundIndex: 0,
    pickerSeat: firstPicker(seatedSeats),
    open: null,
  };
}

export function gameViewOf(game: GameRecord): GameView {
  return {
    rounds: game.rounds,
    roundIndex: game.roundIndex,
    pickerSeat: game.pickerSeat,
    open: game.open,
  };
}

/** Opens a cell for the whole table, carrying the question's own prompt off the pack — the
 *  board only ever held its price. Refuses a cell that does not exist, one already played,
 *  and picking a second cell while one is still open. `pack` must be the same one the board
 *  was built from; who is allowed to ask is checked by the caller. */
export function pickQuestion(
  game: GameRecord,
  pack: Pack,
  cell: { themeIndex: number; questionIndex: number },
  now = Date.now(),
): boolean {
  if (game.open !== null) return false;

  const boardQuestion =
    game.rounds[game.roundIndex]?.themes[cell.themeIndex]?.questions[cell.questionIndex];
  if (!boardQuestion || boardQuestion.played) return false;

  const question =
    pack.rounds[game.roundIndex]?.themes[cell.themeIndex]?.questions[cell.questionIndex];
  if (!question) return false;

  game.open = {
    ...cell,
    kind: question.kind,
    prompt: question.prompt,
    ...(question.options ? { options: question.options } : {}),
    shownAt: now,
    race: null,
    lockedOut: [],
    falseStarts: [],
    answerDeadline: null,
    reveal: null,
  };
  return true;
}

/** The picker hands a `secret` question straight to another seat — `chooseAnswerer(pick)`
 *  (`docs/12-question-engine.md`), no buzzer race involved. Puts that seat directly in the
 *  judged-answerer spot a won race would otherwise reach, and starts the same answer
 *  clock `armBuzzers` would. Refuses for any other kind, once already chosen, or for the
 *  picker's own seat — the whole point is handing it to somebody else. */
export function chooseAnswerer(
  game: GameRecord,
  seat: number,
  answerSeconds: number,
  now = Date.now(),
): boolean {
  if (game.open?.kind !== 'secret') return false;
  if (game.open.race !== null || seat === game.pickerSeat) return false;

  game.open.answerDeadline ??= now + answerSeconds * 1000;
  game.open.race = { openedAt: now, winnerSeat: seat };
  return true;
}

/** Arms the buzzers for the open question — the host's explicit "go" (D-30: nothing
 *  advances until the host says so). Refuses when there is no open question, the buzzers
 *  are already armed, or the question is `secret` — that kind is answered by
 *  `chooseAnswerer`, never a race. The first arm also starts `answerDeadline`, the one
 *  clock for the whole question; a later re-arm (after a wrong answer) leaves it exactly
 *  where it was — it is not extended just because the buzzers reopened. */
export function armBuzzers(game: GameRecord, answerSeconds: number, now = Date.now()): boolean {
  if (!game.open || game.open.kind === 'secret' || game.open.race !== null) return false;

  game.open.answerDeadline ??= now + answerSeconds * 1000;
  game.open.race = { openedAt: now, winnerSeat: null };
  return true;
}

/** A buzz that arrived before the buzzers were armed: bogus, unless the room plays with a
 *  false-start penalty, in which case that seat is shut out of this question — and marked
 *  as a false start specifically, not merely a wrong answer, so the seat's own button can
 *  say which one happened. Returns whether it changed anything, so the caller only
 *  broadcasts when it did. */
export function lockOutFalseStart(game: GameRecord, seat: number): boolean {
  if (!game.open || game.open.race !== null || game.open.lockedOut.includes(seat)) return false;

  game.open.lockedOut.push(seat);
  game.open.falseStarts.push(seat);
  return true;
}

/** Where a buzz's own claimed timestamp lands once it cannot be trusted outright: never
 *  before the buzzers opened, never after the server received it. This is the plausibility
 *  clamp D-07 calls for, not the fairness window itself (Q-06, still open). */
export function clampBuzz(openedAt: number, claimedAt: number, receivedAt: number): number {
  return Math.min(Math.max(claimedAt, openedAt), receivedAt);
}

/** Picks the earliest of the collected buzzes once the collection window has closed,
 *  ignoring anyone locked out in the meantime. A race with no eligible buzz resets to
 *  unarmed rather than sitting decided-with-nobody — the host simply arms it again for
 *  whoever is left, the same control either way. */
export function resolveRace(game: GameRecord, buzzes: Map<number, number>): number | null {
  if (!game.open?.race) return null;

  let winner: number | null = null;
  let earliest = Number.POSITIVE_INFINITY;
  for (const [seat, at] of buzzes) {
    if (game.open.lockedOut.includes(seat)) continue;
    if (at < earliest) {
      earliest = at;
      winner = seat;
    }
  }

  game.open.race = winner === null ? null : { ...game.open.race, winnerSeat: winner };
  return winner;
}

function revealQuestion(game: GameRecord, question: Question): void {
  const open = game.open;
  if (!open) return;
  open.reveal = { right: question.right, content: question.answerContent };
}

/** The host's verdict on whoever the buzzer race gave the floor to. A right answer closes
 *  the question outright: the cell is spent and the answer revealed. A wrong one shuts that
 *  seat out of this question and reopens the buzzers for whoever is left — unless every
 *  seated player has now tried, or the question's own answer clock has already run out, in
 *  which case the question closes anyway, revealed, with nobody having answered it. Refuses
 *  when there is no winner waiting to be judged. Scoring the verdict is the caller's job:
 *  scores live on the room, not the game. */
export function judgeAnswer(
  game: GameRecord,
  pack: Pack,
  seatedSeats: number[],
  correct: boolean,
  now = Date.now(),
): { winnerSeat: number; price: number } | null {
  const open = game.open;
  if (!open?.race || open.race.winnerSeat === null) return null;
  const winnerSeat = open.race.winnerSeat;

  const boardQuestion =
    game.rounds[game.roundIndex]?.themes[open.themeIndex]?.questions[open.questionIndex];
  const question =
    pack.rounds[game.roundIndex]?.themes[open.themeIndex]?.questions[open.questionIndex];
  if (!boardQuestion || !question) return null;

  if (!correct) open.lockedOut.push(winnerSeat);

  const everyoneHasTried = seatedSeats.every((seat) => open.lockedOut.includes(seat));
  const timeIsUp = open.answerDeadline !== null && now >= open.answerDeadline;
  if (correct || everyoneHasTried || timeIsUp) {
    revealQuestion(game, question);
    boardQuestion.played = true;
    // Whoever answered correctly picks next; a question nobody took leaves the previous
    // picker's turn untouched.
    if (correct) game.pickerSeat = winnerSeat;
  } else {
    open.race = null;
  }

  return { winnerSeat, price: boardQuestion.price };
}

/** The host ends the question outright — nobody credited, whichever stage it was in
 *  (waiting for a buzz, or a winner not yet judged). The same reveal a normal close ends
 *  with, just reached by the host's own choice instead of the clock or the last seat
 *  running out. Refuses once the question is already decided, or if there is none open. */
export function giveUpQuestion(game: GameRecord, pack: Pack): boolean {
  const open = game.open;
  if (!open || open.reveal) return false;

  const boardQuestion =
    game.rounds[game.roundIndex]?.themes[open.themeIndex]?.questions[open.questionIndex];
  const question =
    pack.rounds[game.roundIndex]?.themes[open.themeIndex]?.questions[open.questionIndex];
  if (!boardQuestion || !question) return false;

  revealQuestion(game, question);
  boardQuestion.played = true;
  return true;
}

function roundFinished(round: BoardRound | undefined): boolean {
  return (round?.themes ?? []).every((theme) =>
    theme.questions.every((question) => question.played),
  );
}

/** The whole game is over once its last round has nothing left to play — the final round
 *  is not a special case here, just the one that happens to end the game (D-49's cheapest
 *  way: played exactly like any other round). Nothing new is tracked for this: the same
 *  `played` flags that already decide whether to advance a round say this too. */
export function gameEnded(game: GameRecord): boolean {
  return game.roundIndex === game.rounds.length - 1 && roundFinished(game.rounds[game.roundIndex]);
}

/** The host moves on from a decided question back to the board (D-30 — nothing advances by
 *  itself, "next question" and "next round" alike). Refuses while the question is still
 *  live: judging comes first. An emptied round moves straight to the next one — its own
 *  themes are simply whatever the board now shows, nothing more to announce. The last
 *  round emptying is the end of the game, a later step; for now it is just left emptied. */
export function closeQuestion(game: GameRecord): boolean {
  if (!game.open?.reveal) return false;

  game.open = null;
  if (roundFinished(game.rounds[game.roundIndex]) && game.roundIndex + 1 < game.rounds.length) {
    game.roundIndex += 1;
  }
  return true;
}
