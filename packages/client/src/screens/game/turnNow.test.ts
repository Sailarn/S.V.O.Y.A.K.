import type { OpenQuestion, RoomView } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { markedTurn, turnNow } from '@/screens/game/turnNow';

type Game = NonNullable<RoomView['game']>;

/** A table with seat 2 to pick, and whatever the case changes. */
function tableWith(game: Partial<Game>, phase: RoomView['phase'] = 'playing') {
  const round = { name: '1', kind: 'normal', themes: [] };
  return {
    phase,
    game: { rounds: [round], roundIndex: 0, pickerSeat: 2, show: null, open: null, ...game },
  } as unknown as RoomView;
}

function question(open: Partial<OpenQuestion>): Partial<Game> {
  const plain = { kind: 'normal', announcing: false, reveal: null, race: null };
  return { open: { ...plain, ...open } as OpenQuestion };
}

const finalRound = [{ name: 'F', kind: 'final', themes: [] }] as unknown as Game['rounds'];
const auction = { highBid: 100, highBidder: 1, step: 100, turn: [3, 1] } as OpenQuestion['stake'];

describe('turnNow', () => {
  it('is the picker’s while the board waits on them', () => {
    expect(turnNow(tableWith({}))).toEqual({ action: 'pick', seats: [2] });
  });

  it('is the picker’s to give a cat away, or to keep it where the pack lets them', () => {
    const cat = turnNow(tableWith(question({ kind: 'secret' })));
    const keepable = turnNow(tableWith(question({ kind: 'secret', secretKeepable: true })));

    expect(cat).toEqual({ action: 'give', seats: [2] });
    expect(keepable).toEqual({ action: 'giveOrKeep', seats: [2] });
  });

  it('is whoever got the cat’s to name its price', () => {
    const priced = question({
      kind: 'secret',
      race: { openedAt: 0, winnerSeat: 4 },
      secretPrice: { minimum: 100, maximum: 500, step: 100, chosen: null },
    });

    expect(turnNow(tableWith(priced))).toEqual({ action: 'price', seats: [4] });
  });

  it('is the bidder’s in an auction, not the picker’s', () => {
    const bidding = tableWith(question({ kind: 'stake', ...(auction ? { stake: auction } : {}) }));

    expect(turnNow(bidding)).toEqual({ action: 'bid', seats: [3] });
    expect(markedTurn(bidding)).toEqual({ action: 'bid', seats: [3] });
  });

  it('is the striker’s in the final, or everybody’s tied for the strike', () => {
    const one = tableWith({ rounds: finalRound, final: { seats: [1, 3], strikers: [3] } });
    const tied = tableWith({ rounds: finalRound, final: { seats: [1, 3], strikers: [1, 3] } });

    expect(turnNow(one)).toEqual({ action: 'strike', seats: [3] });
    expect(turnNow(tied)).toEqual({ action: 'strike', seats: [1, 3] });
  });

  it('is nobody’s during a question, a show card, a kind’s card, or after the end', () => {
    const show = { step: 'roundEnd', startedAt: 0, until: null, candidates: [] } as const;

    expect(turnNow(tableWith(question({})))).toBeNull();
    expect(turnNow(tableWith(question({ kind: 'secret', announcing: true })))).toBeNull();
    expect(turnNow(tableWith({ show: { ...show, candidates: [] } }))).toBeNull();
    expect(turnNow(tableWith({}, 'ended'))).toBeNull();
    expect(turnNow({ phase: 'lobby', game: null })).toBeNull();
  });
});

describe('markedTurn', () => {
  it('keeps the mark on whoever picked while the question is played for', () => {
    expect(markedTurn(tableWith(question({})))).toEqual({ action: 'pick', seats: [2] });
  });

  it('marks nobody in the final’s own question, on a round’s results or after the end', () => {
    const show = { step: 'roundEnd', startedAt: 0, until: null, candidates: [] } as const;

    expect(markedTurn(tableWith({ rounds: finalRound, ...question({}) }))).toBeNull();
    expect(markedTurn(tableWith({ show: { ...show, candidates: [] } }))).toBeNull();
    expect(markedTurn(tableWith(question({}), 'ended'))).toBeNull();
  });
});
