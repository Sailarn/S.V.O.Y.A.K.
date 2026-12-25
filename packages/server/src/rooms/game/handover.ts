import {
  type OpenQuestion,
  type SecretPriceState,
  type StakeState,
  stepsRemain,
} from '@svoyak/protocol';
import { SECRET_KINDS } from '@svoyak/siq';
import { type GameRecord, liveQuestion } from './record.ts';

// The kinds that hand the floor over without a buzzer race: `secret` to one chosen seat,
// `stake` to an auction's winner, `stakeAll` to everyone once they have staked.

/** The picker hands a `secret` question straight to another seat — `chooseAnswerer(pick)`
 *  (`docs/12-question-engine.md`), no buzzer race involved. Puts that seat directly in the
 *  judged-answerer spot a won race would otherwise reach; its answer clock waits for the
 *  question to be presented (`startFloorClock`, D-95). `secret` never touches
 *  `thinkDeadline` at all, since there is no race to buzz in for. Refuses for any other
 *  kind, once already chosen, or for the picker's own seat — unless the pack lets its
 *  picker keep it (`selectionMode` `any`, D-105). */
export function chooseAnswerer(game: GameRecord, seat: number, now = Date.now()): boolean {
  const open = liveQuestion(game);
  if (!open || !SECRET_KINDS.includes(open.kind)) return false;
  if (open.race !== null || (seat === game.pickerSeat && !open.secretKeepable)) return false;

  open.race = { openedAt: now, winnerSeat: seat };
  return true;
}

/** The kinds whose floor is given, not raced for: a cat's receiver, an auction's winner,
 *  a no-risk question's picker (D-81). */
const GIVEN_FLOOR_KINDS: readonly OpenQuestion['kind'][] = [...SECRET_KINDS, 'stake', 'noRisk'];

/** Whether the seat given the floor is due its answer clock (D-95): the question asks it
 *  something, its price is settled, and the question has been presented in full — its
 *  content played through, every choice up. SIGame asks for the answer only then. A module
 *  cell keeps its own time (D-193). */
export function floorClockDue(open: OpenQuestion): boolean {
  return (
    GIVEN_FLOOR_KINDS.includes(open.kind) &&
    !open.module &&
    asksAQuestion(open) &&
    open.race?.winnerSeat != null &&
    open.answerDeadline === null &&
    open.reveal === null &&
    open.secretPrice?.chosen !== null &&
    open.stepStartedAt !== null &&
    !stepsRemain(open)
  );
}

/** Starts the given floor's answer clock, once it is due (D-95). */
export function startFloorClock(
  game: GameRecord,
  answerSeconds: number,
  now = Date.now(),
): boolean {
  const open = liveQuestion(game);
  if (!open || !floorClockDue(open)) return false;
  open.answerDeadline = now + answerSeconds * 1000;
  return true;
}

/** Whether this cat asks its receiver anything: a cat with no question simply gives them its
 *  price (D-79, D-85), so no answer clock ever starts for it. */
function asksAQuestion(open: OpenQuestion): boolean {
  return open.kind !== 'secretNoQuestion';
}

function isAllowedPrice(price: SecretPriceState, amount: number): boolean {
  if (amount < price.minimum || amount > price.maximum) return false;
  return (
    price.step === 0 || amount === price.maximum || (amount - price.minimum) % price.step === 0
  );
}

/** Whoever a `secret` question was handed to names its price, from the range the pack
 *  allows (D-58) — the question's own content starts here, and the answerer's clock once
 *  it has played (D-95).
 *  Refuses before the hand-over, once a price is settled (chosen, or fixed by the pack),
 *  and for an amount the range does not allow. Who may ask is checked by the caller. */
export function chooseSecretPrice(game: GameRecord, amount: number): boolean {
  const open = liveQuestion(game);
  const price = open?.secretPrice;
  if (!open || !price || price.chosen !== null || open.race?.winnerSeat == null) return false;
  if (!isAllowedPrice(price, amount)) return false;

  price.chosen = amount;
  return true;
}

/** Ends a `stake` auction the instant one seat is left in its turn order, putting that
 *  seat in the judged-answerer spot a won buzzer race or a `secret` hand-over otherwise
 *  reaches; its answer clock waits for the question to be presented (D-95). `stake` never
 *  touches `thinkDeadline` either, the auction itself is the only race. */
function resolveStakeIfDone(stake: StakeState, open: OpenQuestion, now: number): void {
  if (stake.turn.length !== 1) return;
  open.race = { openedAt: now, winnerSeat: stake.turn[0] as number };
}

/** An amount a seat puts up — an auction bid or a private stake — and that seat's score as
 *  it stands, which caps it. */
export interface StakeOffer {
  seat: number;
  amount: number;
  seatScore: number;
}

/** Whoever is at the front of a `stake` auction's turn bids — a raise over the current
 *  high bid (or the pack's own minimum on the picker's opening turn), a multiple of the
 *  pack's own step, at most its own maximum, and never more than the greater of the
 *  bidder's own current score or the minimum itself (D-52) — the minimum is always
 *  biddable, even at a score of zero or below, the same as any other question can send a
 *  score negative. Betting a seat's entire current score (an all-in) is accepted as a raise
 *  regardless of the maximum or step, but never opens below the minimum (D-241). A bid sends its seat to the back of the
 *  turn order for another round. */
export function placeBid(
  game: GameRecord,
  { seat, amount, seatScore, now = Date.now() }: StakeOffer & { now?: number },
): boolean {
  const open = liveQuestion(game);
  if (!open?.stake || open.stake.turn[0] !== seat) return false;

  const { minimum, maximum, step } = open.stake;
  const isAllIn = amount === seatScore && seatScore > (open.stake.highBid ?? minimum - 1);
  if (!isAllIn) {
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
  resolveStakeIfDone(open.stake, open, now);
  return true;
}

/** Whoever is at the front of a `stake` auction's turn drops out entirely — refused on the
 *  picker's own opening turn, before anyone has bid: "the picker bids first" is enforced,
 *  not a suggestion (D-52). */
export function passBid(game: GameRecord, seat: number, now = Date.now()): boolean {
  const open = liveQuestion(game);
  if (!open?.stake || open.stake.turn[0] !== seat || open.stake.highBid === null) return false;

  open.stake.turn = open.stake.turn.slice(1);
  resolveStakeIfDone(open.stake, open, now);
  return true;
}

/** After a bid, whoever has no more than it is out of the auction by themselves, as in SIGame
 *  (D-236): nothing but passing is left to them. A bid is always possible with more. */
export function passWhoCannotOutbid(
  game: GameRecord,
  scores: Record<number, number>,
  now = Date.now(),
): boolean {
  const open = liveQuestion(game);
  const stake = open?.stake;
  if (!open || !stake || stake.highBid === null || open.race !== null) return false;

  const highBid = stake.highBid;
  stake.turn = stake.turn.filter(
    (seat) => seat === stake.highBidder || (scores[seat] ?? 0) > highBid,
  );
  resolveStakeIfDone(stake, open, now);
  return true;
}

/** Puts a stake down for a seat still thinking. Once every seated seat has staked, judging
 *  becomes `AllAnswerState`'s own shape — the same list `forAll` already uses, just seeded
 *  here instead of at pick time. */
export function putStake(open: OpenQuestion, seat: number, amount: number): void {
  if (!open.stakeAll) return;
  open.stakeAll.stakes[seat] = amount;
  open.stakeAll.pending = open.stakeAll.pending.filter((entry) => entry !== seat);
  if (open.stakeAll.pending.length === 0) {
    open.allAnswer = { pending: [...open.stakeAll.seats] };
  }
}

/** A seat's own private stake for a `stakeAll` question — any amount from `0` up to the
 *  greater of its own current score or `0` (D-52): the minimum is always `0`, so there is
 *  no floor a broke seat cannot reach the way a `stake` auction's board price sometimes is. */
export function setStake(game: GameRecord, { seat, amount, seatScore }: StakeOffer): boolean {
  const open = liveQuestion(game);
  if (!open?.stakeAll?.pending.includes(seat)) return false;
  if (amount < 0 || amount > Math.max(seatScore, 0)) return false;

  putStake(open, seat, amount);
  return true;
}
