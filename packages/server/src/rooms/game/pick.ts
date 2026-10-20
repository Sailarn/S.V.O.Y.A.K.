import {
  type BoardRound,
  type HostAnswer,
  isCellLocked,
  type OpenQuestion,
  parseRightPoint,
  pointTolerance,
  type SecretPriceState,
} from '@svoyak/protocol';
import {
  type ContentItem,
  type Pack,
  type PriceRange,
  type Question,
  type QuestionKind,
  SECRET_KINDS,
} from '@svoyak/siq';
import { openModule } from './module.ts';
import { boardCellOf, type Cell, type GameRecord, packQuestionOf } from './record.ts';

/** The picker first, then the rest of the seated seats in ascending order, wrapping — a
 *  `stake` auction's own turn order (D-52), and where a `pickerSeat` outside `seatedSeats`
 *  (nobody left in that seat) simply falls back to seat order as it stands. */
function biddingOrder(seatedSeats: number[], pickerSeat: number | null): number[] {
  const sorted = [...seatedSeats].sort((left, right) => left - right);
  const pickerIndex = pickerSeat === null ? -1 : sorted.indexOf(pickerSeat);
  if (pickerIndex === -1) return sorted;
  return [...sorted.slice(pickerIndex), ...sorted.slice(0, pickerIndex)];
}

/** SIGame's bid step for a round (`GameController.StakeStep`, D-86): the largest power of
 *  ten no bigger than the round's lowest price — 100 for a 100–500 round, 10 for 10–50. */
function roundBidStep(round: BoardRound | undefined, boardPrice: number): number {
  const prices = (round?.themes ?? [])
    .flatMap((theme) => theme.questions.map((question) => question.price))
    .filter((price) => price > 0);
  const lowest = Math.max(1, prices.length > 0 ? Math.min(...prices) : boardPrice);
  return 10 ** Math.floor(Math.log10(lowest));
}

/** The auction's bid range (D-52, D-86): the pack's own, when it sets one; otherwise
 *  SIGame's — the cell's price to open, any amount above it in the round's bid step, as
 *  high as the bidder can afford. `maximum` is `null` for no ceiling — never `Infinity`,
 *  which crosses the wire to the client as JSON. */
function stakeRange(
  range: PriceRange | undefined,
  round: BoardRound | undefined,
  boardPrice: number,
): { minimum: number; maximum: number | null; step: number } {
  return {
    minimum: range && range.minimum > 0 ? range.minimum : boardPrice,
    maximum: range && range.maximum > 0 ? range.maximum : null,
    step: range && range.step > 0 ? range.step : roundBidStep(round, boardPrice),
  };
}

function fixedPrice(price: number): SecretPriceState {
  return { minimum: price, maximum: price, step: 0, chosen: price };
}

/** A `secret` question's price, read exactly the way SIGame reads it (D-58). A maximum of
 *  0 means "the round's own lowest or highest positive price" — a range whose step is the
 *  whole distance between them, so only the two ends are allowed. A pack that names no
 *  price keeps the board's own. */
function secretPriceFrom(
  range: PriceRange | undefined,
  round: BoardRound | undefined,
  boardPrice: number,
): SecretPriceState {
  if (!range) return fixedPrice(boardPrice);

  if (range.maximum === 0) {
    const prices = (round?.themes ?? [])
      .flatMap((theme) => theme.questions.map((question) => question.price))
      .filter((price) => price > 0);
    if (prices.length === 0) return fixedPrice(boardPrice);
    const lowest = Math.min(...prices);
    const highest = Math.max(...prices);
    if (lowest === highest) return fixedPrice(lowest);
    return { minimum: lowest, maximum: highest, step: highest - lowest, chosen: null };
  }

  if (range.minimum === range.maximum) return fixedPrice(range.minimum);
  return { minimum: range.minimum, maximum: range.maximum, step: range.step, chosen: null };
}

function wordsOf(content: ContentItem[]): string {
  return content
    .filter((item) => item.kind === 'text')
    .map((item) => item.value.trim())
    .join(' ');
}

/** The answer as the host reads it while the question is on (D-97): to accept, the short
 *  right answers — for lettered choices, each right letter with its own words — then the
 *  detailed answer's words, each said once; not to accept, the pack's wrong answers.
 *  Pictures, clips and sounds are left out. */
export function hostAnswerOf(question: Question): HostAnswer {
  // A picture-point question's right answer is a spot, not words to read out (D-106).
  const said = question.point ? [] : question.right;
  const right = said.map((answer) => {
    const option = question.options?.find((choice) => choice.label === answer);
    const words = option ? wordsOf(option.content) : '';
    return words ? `${answer} — ${words}` : answer;
  });
  const detailed = question.answerContent
    .filter((item) => item.kind === 'text')
    .map((item) => item.value.trim());
  return {
    right: [...new Set([...right, ...detailed].filter((line) => line !== ''))],
    wrong: [...new Set(question.wrong.map((answer) => answer.trim()))].filter(
      (answer) => answer !== '',
    ),
  };
}

/** A picture-point question as it opens (D-106): its tolerance, its picture's ratio, no taps
 *  yet — or, when its pack broke it (no picture, a right answer that is no spot), flagged to
 *  play as a plain one, the host told. Nothing for any other question. */
function pointOf(question: Question): Pick<OpenQuestion, 'point' | 'pointBroken'> {
  if (!question.point) return {};
  const right = parseRightPoint(question.right[0]);
  const hasPicture = question.prompt.some((item) => item.kind === 'image');
  if (!right || !hasPicture) return { pointBroken: true };
  return {
    point: { tolerance: pointTolerance(question.point.deviation), ratio: right.ratio, taps: [] },
  };
}

/** The special questions that get a card of their own before the question (D-84). The
 *  cat's variants do not: their hand-over screen already says what they are. */
const KINDS_ANNOUNCED: ReadonlySet<QuestionKind> = new Set([
  'noRisk',
  'stake',
  'forAll',
  'stakeAll',
]);

/** The host moves on from the picked cell's theme and price — and a special question's
 *  own card — to the question itself (D-77, D-84):
 *  it comes up for everyone from this moment, media and all. Refuses when there is no
 *  announced question. */
export function showQuestion(game: GameRecord, now = Date.now()): boolean {
  const open = game.open;
  if (!open?.announcing) return false;
  // A special question's own card comes first, and waits for the host too (D-84).
  if (KINDS_ANNOUNCED.has(open.kind) && !open.kindAnnounced && !open.turn) {
    open.kindAnnounced = true;
    return true;
  }
  open.announcing = false;
  open.shownAt = now;
  return true;
}

/** Opens a cell for the whole table, carrying the question's own prompt off the pack — the
 *  board only ever held its price. Refuses a cell that does not exist, one already played,
 *  one waiting its turn in a theme played in order, and picking a second cell while one is
 *  still open. `pack` must be the same one the board
 *  was built from; who is allowed to ask is checked by the caller. */
export function pickQuestion(
  game: GameRecord,
  pack: Pack,
  cell: Cell,
  seatedSeats: number[],
  now = Date.now(),
): boolean {
  // The show's own cards come before any pick (D-74).
  if (game.open !== null || game.show !== null) return false;

  const boardQuestion = boardCellOf(game, cell);
  if (!boardQuestion || boardQuestion.played) return false;
  const theme = game.rounds[game.roundIndex]?.themes[cell.themeIndex];
  // A question waiting its turn is closed to everyone, the host too (D-128).
  if (theme && isCellLocked(theme, cell.questionIndex)) return false;

  const question = packQuestionOf(game, pack, cell);
  if (!question) return false;
  // In turn-taking an ordinary question is the picker's own, as no-risk (D-152).
  const turn = game.turnTaking === true && question.kind === 'simple';
  const kind = turn ? 'noRisk' : question.kind;

  game.open = {
    ...cell,
    ...(question.module ? { module: openModule(question.module) } : {}),
    kind,
    ...(turn ? { turn: true as const } : {}),
    prompt: question.prompt,
    ...(question.hostNote ? { hostNote: question.hostNote } : {}),
    ...(question.unknownType ? { unknownType: question.unknownType } : {}),
    ...pointOf(question),
    hostAnswer: hostAnswerOf(question),
    ...(question.answerSeconds ? { answerSeconds: question.answerSeconds } : {}),
    step: 0,
    // Nothing plays until the content is on screen: its first step starts it (D-80).
    playback: { playing: false, at: 0, anchoredAt: now, heldSince: null },
    answerPlayback: null,
    stepStartedAt: null,
    stepUntil: null,
    ...(question.options ? { options: question.options } : {}),
    ...(question.kind === 'stake'
      ? {
          stake: {
            turn: biddingOrder(seatedSeats, game.pickerSeat),
            highBid: null,
            highBidder: null,
            ...stakeRange(question.stake, game.rounds[game.roundIndex], boardQuestion.price),
          },
        }
      : {}),
    ...(SECRET_KINDS.includes(question.kind)
      ? {
          secretPrice: secretPriceFrom(
            question.secret?.price,
            game.rounds[game.roundIndex],
            boardQuestion.price,
          ),
          ...(question.secret?.theme ? { secretTheme: question.secret.theme } : {}),
          ...(question.secret?.selectionMode === 'any' ? { secretKeepable: true } : {}),
        }
      : {}),
    ...(question.kind === 'forAll' ? { allAnswer: { pending: [...seatedSeats] } } : {}),
    ...(question.kind === 'stakeAll'
      ? { stakeAll: { seats: [...seatedSeats], pending: [...seatedSeats], stakes: {} } }
      : {}),
    announcing: true,
    kindAnnounced: false,
    shownAt: now,
    // A no-risk question is the picker's own, answered alone with no race (D-81).
    race:
      kind === 'noRisk' && game.pickerSeat !== null
        ? { openedAt: now, winnerSeat: game.pickerSeat }
        : null,
    lockedOut: [],
    passed: [],
    falseStartUntil: {},
    wrongLabels: [],
    answers: {},
    verdicts: {},
    thinkDeadline: null,
    pausedAt: null,
    answerDeadline: null,
    reveal: null,
  };
  return true;
}
