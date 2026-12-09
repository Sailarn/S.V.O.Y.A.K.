import { isCellLocked } from '@svoyak/protocol';
import { type Pack, type QuestionKind, SECRET_KINDS } from '@svoyak/siq';
import { biddingOrder, secretPriceFrom, stakeRange } from './cellPrices.ts';
import { openModule } from './module.ts';
import { numberOf } from './numbers.ts';
import { hostAnswerOf, pointOf } from './questionOpening.ts';

import { boardCellOf, type Cell, type GameRecord, packQuestionOf } from './record.ts';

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
    ...numberOf(question),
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
