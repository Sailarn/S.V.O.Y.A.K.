import type { BoardRound, GameView, OpenQuestion, StakeState } from '@svoyak/protocol';
import type { Pack, PriceRange, Question } from '@svoyak/siq';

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

/** The picker first, then the rest of the seated seats in ascending order, wrapping — a
 *  `stake` auction's own turn order (D-52), and where a `pickerSeat` outside `seatedSeats`
 *  (nobody left in that seat) simply falls back to seat order as it stands. */
function biddingOrder(seatedSeats: number[], pickerSeat: number | null): number[] {
  const sorted = [...seatedSeats].sort((left, right) => left - right);
  const pickerIndex = pickerSeat === null ? -1 : sorted.indexOf(pickerSeat);
  if (pickerIndex === -1) return sorted;
  return [...sorted.slice(pickerIndex), ...sorted.slice(0, pickerIndex)];
}

/** The pack's own bid range (D-52): a pack that sets none uses the board's own price as
 *  both the minimum and the step, so the auction opens at the cell's price and rises by
 *  it, rather than inventing an unrelated scale. `maximum` is `null` for no ceiling —
 *  never `Infinity`, which crosses the wire to the client as JSON. */
function stakeRange(
  range: PriceRange | undefined,
  boardPrice: number,
): { minimum: number; maximum: number | null; step: number } {
  return {
    minimum: range && range.minimum > 0 ? range.minimum : boardPrice,
    maximum: range && range.maximum > 0 ? range.maximum : null,
    step: range && range.step > 0 ? range.step : boardPrice,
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
  seatedSeats: number[],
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
    ...(question.kind === 'stake'
      ? {
          stake: {
            turn: biddingOrder(seatedSeats, game.pickerSeat),
            highBid: null,
            highBidder: null,
            ...stakeRange(question.stake, boardQuestion.price),
          },
        }
      : {}),
    ...(question.kind === 'forAll' ? { allAnswer: { pending: [...seatedSeats] } } : {}),
    ...(question.kind === 'stakeAll'
      ? { stakeAll: { pending: [...seatedSeats], stakes: {} } }
      : {}),
    shownAt: now,
    race: null,
    lockedOut: [],
    falseStarts: [],
    wrongLabels: [],
    thinkDeadline: null,
    pausedAt: null,
    answerDeadline: null,
    reveal: null,
  };
  return true;
}

/** The picker hands a `secret` question straight to another seat — `chooseAnswerer(pick)`
 *  (`docs/12-question-engine.md`), no buzzer race involved. Puts that seat directly in the
 *  judged-answerer spot a won race would otherwise reach, and starts the same personal
 *  `answerDeadline` a won race would (D-54) — `secret` never touches `thinkDeadline` at
 *  all, since there is no race to buzz in for. Refuses for any other kind, once already
 *  chosen, or for the picker's own seat — the whole point is handing it to somebody else. */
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

/** Ends a `stake` auction the instant one seat is left in its turn order, putting that
 *  seat in the judged-answerer spot a won buzzer race or a `secret` hand-over otherwise
 *  reaches, and starting the same personal `answerDeadline` either would (D-54) — `stake`
 *  never touches `thinkDeadline` either, the auction itself is the only race. */
function resolveStakeIfDone(
  stake: StakeState,
  open: OpenQuestion,
  answerSeconds: number,
  now: number,
): void {
  if (stake.turn.length !== 1) return;
  open.answerDeadline ??= now + answerSeconds * 1000;
  open.race = { openedAt: now, winnerSeat: stake.turn[0] as number };
}

/** Whoever is at the front of a `stake` auction's turn bids — a raise over the current
 *  high bid (or the pack's own minimum on the picker's opening turn), a multiple of the
 *  pack's own step, at most its own maximum, and never more than the greater of the
 *  bidder's own current score or the minimum itself (D-52) — the minimum is always
 *  biddable, even at a score of zero or below, the same as any other question can send a
 *  score negative. Betting a seat's entire current score (an all-in) is always accepted
 *  as a raise regardless of the maximum or step. A bid sends its seat to the back of the
 *  turn order for another round. */
export function placeBid(
  game: GameRecord,
  seat: number,
  amount: number,
  seatScore: number,
  answerSeconds: number,
  now = Date.now(),
): boolean {
  const open = game.open;
  if (!open?.stake || open.stake.turn[0] !== seat) return false;

  const isAllIn = amount === seatScore && seatScore > (open.stake.highBid ?? -1);
  if (!isAllIn) {
    const { minimum, maximum, step } = open.stake;
    // The minimum is always within reach, whatever a seat's own score already is — bidding
    // it (or the board's own price) can send a score negative, same as a wrong answer
    // anywhere else. Only a bid ABOVE the minimum is capped by what the seat actually has.
    const canAfford = amount <= Math.max(seatScore, minimum);
    const isLegalRaise =
      amount >= minimum &&
      (maximum === null || amount <= maximum) &&
      canAfford &&
      amount > (open.stake.highBid ?? -1) &&
      (amount - minimum) % step === 0;
    if (!isLegalRaise) return false;
  }

  open.stake.highBid = amount;
  open.stake.highBidder = seat;
  open.stake.turn = [...open.stake.turn.slice(1), seat];
  resolveStakeIfDone(open.stake, open, answerSeconds, now);
  return true;
}

/** Whoever is at the front of a `stake` auction's turn drops out entirely — refused on the
 *  picker's own opening turn, before anyone has bid: "the picker bids first" is enforced,
 *  not a suggestion (D-52). */
export function passBid(
  game: GameRecord,
  seat: number,
  answerSeconds: number,
  now = Date.now(),
): boolean {
  const open = game.open;
  if (!open?.stake || open.stake.turn[0] !== seat || open.stake.highBid === null) return false;

  open.stake.turn = open.stake.turn.slice(1);
  resolveStakeIfDone(open.stake, open, answerSeconds, now);
  return true;
}

/** A seat's own private stake for a `stakeAll` question — any amount from `0` up to the
 *  greater of its own current score or `0` (D-52): the minimum is always `0`, so there is
 *  no floor a broke seat cannot reach the way a `stake` auction's board price sometimes is.
 *  Once every seated seat has staked, judging becomes `AllAnswerState`'s own shape — the
 *  same list `forAll` already uses, just seeded here instead of at pick time. */
export function setStake(
  game: GameRecord,
  seat: number,
  amount: number,
  seatScore: number,
): boolean {
  const open = game.open;
  if (!open?.stakeAll?.pending.includes(seat)) return false;
  if (amount < 0 || amount > Math.max(seatScore, 0)) return false;

  open.stakeAll.stakes[seat] = amount;
  open.stakeAll.pending = open.stakeAll.pending.filter((entry) => entry !== seat);
  if (open.stakeAll.pending.length === 0) {
    open.allAnswer = { pending: Object.keys(open.stakeAll.stakes).map(Number) };
  }
  return true;
}

/** Kinds that never race for an answerer at all — `secret` and `stake` hand the floor to
 *  one seat directly, `forAll` and `stakeAll` give it to everyone at once. `armBuzzers`
 *  refuses all four; each has its own way in instead (`chooseAnswerer`, `placeBid`/
 *  `passBid`, `setStake`, or simply being picked). */
const NO_RACE_KINDS = new Set(['secret', 'stake', 'forAll', 'stakeAll']);

/** Arms the buzzers for the open question — the host's explicit "go" (D-30: nothing
 *  advances until the host says so). Refuses when there is no open question, the buzzers
 *  are already armed, or the question's own kind never races for an answerer at all
 *  (`NO_RACE_KINDS`). The first arm starts `thinkDeadline`, the table's own clock for
 *  buzzing in; a later re-arm (after a wrong answer, or nobody buzzing in time) pushes it
 *  forward by exactly how long the buzzers sat closed (`pausedAt`) — that clock is paused
 *  for the whole gap, not still running against a table nobody could act on (D-54). */
export function armBuzzers(game: GameRecord, thinkSeconds: number, now = Date.now()): boolean {
  if (!game.open || NO_RACE_KINDS.has(game.open.kind)) return false;
  if (game.open.race !== null) return false;

  if (game.open.thinkDeadline === null) {
    game.open.thinkDeadline = now + thinkSeconds * 1000;
  } else if (game.open.pausedAt !== null) {
    game.open.thinkDeadline += now - game.open.pausedAt;
  }
  game.open.pausedAt = null;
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
 *  ignoring anyone locked out in the meantime. Either way, the table's own `thinkDeadline`
 *  pauses right here (D-54) — nobody is left waiting for a *new* buzz, whether because
 *  someone just won this one or because the window closed on nobody. A race with no
 *  eligible buzz resets to unarmed rather than sitting decided-with-nobody — the host
 *  simply arms it again for whoever is left. A winner gets their own fresh `answerDeadline`
 *  (`answerSeconds`), the same length whoever they are and however much of `thinkDeadline`
 *  they had left when they buzzed. */
export function resolveRace(
  game: GameRecord,
  buzzes: Map<number, number>,
  answerSeconds: number,
  now = Date.now(),
): number | null {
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

  game.open.pausedAt = now;
  if (winner === null) {
    game.open.race = null;
  } else {
    game.open.race = { ...game.open.race, winnerSeat: winner };
    game.open.answerDeadline = now + answerSeconds * 1000;
  }
  return winner;
}

function revealQuestion(game: GameRecord, question: Question): void {
  const open = game.open;
  if (!open) return;
  open.reveal = { right: question.right, content: question.answerContent };
}

/** The host's verdict on whoever the race, hand-over or auction gave the floor to. A right
 *  answer closes the question outright: the cell is spent and the answer revealed. A wrong
 *  one shuts that seat out of this question and reopens the buzzers for whoever is left —
 *  `thinkDeadline` stays exactly where `resolveRace` paused it when this seat won the race,
 *  untouched here, so the table's own buzzing-in time never moves just because judging
 *  took a while (D-54) — unless every seated player has now tried, the table's own clock
 *  had already run out the moment this seat buzzed, or the kind only ever gives one seat a
 *  turn at all (`secret`, `stake` — answered alone, so a wrong guess ends it exactly like
 *  everyone having tried) — in which case the question closes anyway, revealed, with
 *  nobody having answered it. Refuses when there is no winner waiting to be judged. Scoring
 *  the verdict is the caller's job: scores live on the room, not the game. */
export function judgeAnswer(
  game: GameRecord,
  pack: Pack,
  seatedSeats: number[],
  correct: boolean,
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

  const answersAlone = open.kind === 'secret' || open.kind === 'stake';
  const everyoneHasTried =
    answersAlone || seatedSeats.every((seat) => open.lockedOut.includes(seat));
  // Whether the table's own clock had already run out at the moment this seat's buzz was
  // accepted (when `resolveRace` paused it) — not whether `now` (judging can take a while)
  // is past it, which `thinkDeadline` being paused makes irrelevant.
  const timeIsUp =
    open.thinkDeadline !== null && open.pausedAt !== null && open.pausedAt >= open.thinkDeadline;
  if (correct || everyoneHasTried || timeIsUp) {
    revealQuestion(game, question);
    boardQuestion.played = true;
    // Whoever answered correctly picks next; a question nobody took leaves the previous
    // picker's turn untouched.
    if (correct) game.pickerSeat = winnerSeat;
  } else {
    open.race = null;
    open.answerDeadline = null;
  }

  const price =
    open.kind === 'stake' && open.stake?.highBid != null ? open.stake.highBid : boardQuestion.price;
  return { winnerSeat, price };
}

/** The seat the buzzer race gave the floor to taps straight off the pack's own lettered
 *  `options` instead of answering aloud — judged immediately against the pack's own right
 *  answer, reaching the exact same outcome `judgeAnswer` would from the host's own hand, so
 *  it reuses it rather than repeating what a right or wrong verdict does. Refused for a
 *  question the pack gave no options to, a label it never offered, a seat that is not the
 *  one currently holding the floor, or once the question is already revealed. A wrong pick
 *  stays in `wrongLabels` for the rest of the question, so whoever answers next can see
 *  what is already ruled out. */
export function selectAnswer(
  game: GameRecord,
  pack: Pack,
  seatedSeats: number[],
  seat: number,
  label: string,
): { winnerSeat: number; price: number; correct: boolean } | null {
  const open = game.open;
  if (!open?.options?.some((option) => option.label === label)) return null;
  if (open.race?.winnerSeat !== seat || open.reveal) return null;

  const question =
    pack.rounds[game.roundIndex]?.themes[open.themeIndex]?.questions[open.questionIndex];
  if (!question) return null;

  const correct = question.right.includes(label);
  if (!correct && !open.wrongLabels.includes(label)) open.wrongLabels.push(label);

  const verdict = judgeAnswer(game, pack, seatedSeats, correct);
  return verdict && { ...verdict, correct };
}

/** The host's verdict on one seat of a `forAll` question, or of a `stakeAll` one once every
 *  seat has staked — both put everyone in the answering spot at once (`chooseAnswerer(all)`),
 *  so there is no single floor to judge; the host works through them one at a time instead,
 *  in whatever order they like. The question closes and reveals itself the moment the last
 *  pending seat gets a verdict. Refuses for a seat that has already been judged, or isn't
 *  part of this question at all. */
export function judgeSeatAnswer(
  game: GameRecord,
  pack: Pack,
  seat: number,
): { price: number } | null {
  const open = game.open;
  if (!open?.allAnswer?.pending.includes(seat)) return null;

  const boardQuestion =
    game.rounds[game.roundIndex]?.themes[open.themeIndex]?.questions[open.questionIndex];
  const question =
    pack.rounds[game.roundIndex]?.themes[open.themeIndex]?.questions[open.questionIndex];
  if (!boardQuestion || !question) return null;

  open.allAnswer.pending = open.allAnswer.pending.filter((entry) => entry !== seat);
  if (open.allAnswer.pending.length === 0) {
    revealQuestion(game, question);
    boardQuestion.played = true;
  }

  // stakeAll scores each seat against its own stake, not the board's shared price.
  const price = open.kind === 'stakeAll' ? (open.stakeAll?.stakes[seat] ?? 0) : boardQuestion.price;
  return { price };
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
