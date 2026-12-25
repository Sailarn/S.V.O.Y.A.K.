import { describe, expect, it } from 'vitest';
import {
  ANSWER_SECONDS,
  handedSecret,
  pack,
  packWithSecretPrice,
  pickShown,
  SECRET_CELL,
  stakeGame,
} from './fixture.ts';
import {
  chooseAnswerer,
  chooseSecretPrice,
  passBid,
  placeBid,
  setStake,
  startFloorClock,
} from './handover.ts';
import { startGameRecord } from './record.ts';
import { nextStep, startSteps } from './steps.ts';
import { giveUpQuestion } from './verdict.ts';

describe('chooseAnswerer', () => {
  it('hands the question to another seat, its clock left for once the question has played', () => {
    const fixed = packWithSecretPrice(undefined);
    const game = startGameRecord(fixed, [1, 2]);
    pickShown(game, fixed, SECRET_CELL, [1, 2]);

    expect(chooseAnswerer(game, 2, 1_000)).toBe(true);
    expect(game.open?.race).toEqual({ openedAt: 1_000, winnerSeat: 2 });
    expect(game.open?.answerDeadline).toBeNull();
  });

  it('leaves the answer clock for later while the price is still to be chosen', () => {
    const game = handedSecret();

    expect(game.open?.race).toEqual({ openedAt: 1_000, winnerSeat: 2 });
    expect(game.open?.answerDeadline).toBeNull();
  });

  it('refuses to hand it to the picker themselves', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 2 }, [1, 2]);

    expect(chooseAnswerer(game, 1)).toBe(false);
    expect(game.open?.race).toBeNull();
  });

  it('lets the picker keep a cat the pack says may be kept', () => {
    const keepable = structuredClone(pack);
    const cat = keepable.rounds[0]?.themes[0]?.questions[2];
    if (cat?.secret) cat.secret.selectionMode = 'any';
    const game = startGameRecord(keepable, [1, 2]);
    pickShown(game, keepable, { themeIndex: 0, questionIndex: 2 }, [1, 2]);

    expect(chooseAnswerer(game, 1, 1_000)).toBe(true);
    expect(game.open?.race).toEqual({ openedAt: 1_000, winnerSeat: 1 });
  });

  it('refuses for a question that is not secret', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);

    expect(chooseAnswerer(game, 2)).toBe(false);
  });

  it('refuses once an answerer is already chosen', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 2 }, [1, 2]);
    chooseAnswerer(game, 2, 1_000);

    expect(chooseAnswerer(game, 2, 2_000)).toBe(false);
    expect(game.open?.race?.openedAt).toBe(1_000);
  });

  it('refuses when there is no open question', () => {
    const game = startGameRecord(pack, [1, 2]);

    expect(chooseAnswerer(game, 2)).toBe(false);
  });
});

describe('chooseSecretPrice', () => {
  it("lets the answerer take the round's lowest price", () => {
    const game = handedSecret();

    expect(chooseSecretPrice(game, 100)).toBe(true);
    expect(game.open?.secretPrice?.chosen).toBe(100);
    expect(game.open?.answerDeadline).toBeNull();
  });

  it("lets the answerer take the round's highest price", () => {
    const game = handedSecret();

    expect(chooseSecretPrice(game, 500)).toBe(true);
  });

  it("refuses anything between the round's lowest and highest", () => {
    const game = handedSecret();

    expect(chooseSecretPrice(game, 300)).toBe(false);
    expect(game.open?.secretPrice?.chosen).toBeNull();
  });

  it('allows any amount in a range with no step', () => {
    const game = handedSecret(packWithSecretPrice({ minimum: 500, maximum: 1000, step: 0 }));

    expect(chooseSecretPrice(game, 730)).toBe(true);
  });

  it('allows the minimum plus whole steps, or the maximum itself', () => {
    const stepped = packWithSecretPrice({ minimum: 100, maximum: 450, step: 100 });

    expect(chooseSecretPrice(handedSecret(stepped), 300)).toBe(true);
    expect(chooseSecretPrice(handedSecret(stepped), 450)).toBe(true);
    expect(chooseSecretPrice(handedSecret(stepped), 250)).toBe(false);
  });

  it('refuses an amount outside the range', () => {
    const game = handedSecret(packWithSecretPrice({ minimum: 500, maximum: 1000, step: 0 }));

    expect(chooseSecretPrice(game, 400)).toBe(false);
    expect(chooseSecretPrice(game, 1100)).toBe(false);
  });

  it('refuses a second choice', () => {
    const game = handedSecret();
    chooseSecretPrice(game, 100);

    expect(chooseSecretPrice(game, 500)).toBe(false);
    expect(game.open?.secretPrice?.chosen).toBe(100);
  });

  it('refuses before the question has been handed to anyone', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, SECRET_CELL, [1, 2]);

    expect(chooseSecretPrice(game, 100)).toBe(false);
  });

  it('refuses for a price the pack already fixed', () => {
    const game = handedSecret(packWithSecretPrice({ minimum: 700, maximum: 700, step: 0 }));

    expect(chooseSecretPrice(game, 700)).toBe(false);
  });
});

describe('placeBid', () => {
  it("accepts the picker's opening bid at the pack's own minimum", () => {
    const game = stakeGame([1, 2, 3]);

    expect(placeBid(game, { seat: 1, amount: 100, seatScore: 500, now: 1_000 })).toBe(true);
    expect(game.open?.stake).toMatchObject({ turn: [2, 3, 1], highBid: 100, highBidder: 1 });
    // The answer clock starts once the auction resolves, not on the opening bid — two
    // more seats still have a turn to take.
    expect(game.open?.answerDeadline).toBeNull();
  });

  it('refuses out of turn', () => {
    const game = stakeGame([1, 2, 3]);

    expect(placeBid(game, { seat: 2, amount: 100, seatScore: 500 })).toBe(false);
    expect(game.open?.stake?.highBid).toBeNull();
  });

  it('refuses a raise that is not a multiple of the pack own step above the minimum', () => {
    const game = stakeGame([1, 2, 3]);
    placeBid(game, { seat: 1, amount: 100, seatScore: 500 });

    expect(placeBid(game, { seat: 2, amount: 150, seatScore: 500 })).toBe(false);
    expect(game.open?.stake?.highBid).toBe(100);
  });

  it('refuses a bid that does not exceed the current high bid', () => {
    const game = stakeGame([1, 2, 3]);
    placeBid(game, { seat: 1, amount: 100, seatScore: 500 });

    expect(placeBid(game, { seat: 2, amount: 100, seatScore: 500 })).toBe(false);
  });

  it('refuses a bid above the pack own maximum', () => {
    const game = stakeGame([1, 2, 3]);
    placeBid(game, { seat: 1, amount: 100, seatScore: 5_000 });

    expect(placeBid(game, { seat: 2, amount: 1_100, seatScore: 5_000 })).toBe(false);
  });

  it('accepts the minimum even from a seat with nothing to its name', () => {
    const game = stakeGame([1, 2, 3]);

    expect(placeBid(game, { seat: 1, amount: 100, seatScore: 0 })).toBe(true);
  });

  it('refuses a raise above the minimum that the seat cannot afford', () => {
    const game = stakeGame([1, 2, 3]);

    expect(placeBid(game, { seat: 1, amount: 200, seatScore: 50 })).toBe(false);
  });

  it("refuses to open with an all-in below the pack's own minimum", () => {
    const game = stakeGame([1, 2, 3]);

    expect(placeBid(game, { seat: 1, amount: 50, seatScore: 50 })).toBe(false);
    expect(game.open?.stake?.highBid).toBeNull();
  });

  it('sends a raise to the back of the turn, giving the rest another chance', () => {
    const game = stakeGame([1, 2, 3]);
    placeBid(game, { seat: 1, amount: 100, seatScore: 500 });

    placeBid(game, { seat: 2, amount: 200, seatScore: 500 });

    expect(game.open?.stake?.turn).toEqual([3, 1, 2]);
  });

  it('resolves the auction once one seat is left, its clock left for once the question has played', () => {
    const game = stakeGame([1, 2]);
    placeBid(game, { seat: 1, amount: 100, seatScore: 500, now: 1_000 });

    passBid(game, 2, 2_000);

    expect(game.open?.stake?.turn).toEqual([1]);
    expect(game.open?.race).toEqual({ openedAt: 2_000, winnerSeat: 1 });
    expect(game.open?.answerDeadline).toBeNull();
  });

  it('refuses for a question that is not an auction', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);

    expect(placeBid(game, { seat: 1, amount: 100, seatScore: 500 })).toBe(false);
  });
});

describe('passBid', () => {
  it("refuses the picker's own opening turn — nobody may pass before the first bid", () => {
    const game = stakeGame([1, 2, 3]);

    expect(passBid(game, 1)).toBe(false);
    expect(game.open?.stake?.turn).toEqual([1, 2, 3]);
  });

  it('refuses out of turn', () => {
    const game = stakeGame([1, 2, 3]);
    placeBid(game, { seat: 1, amount: 100, seatScore: 500 });

    expect(passBid(game, 3)).toBe(false);
  });

  it('drops a seat out of the turn entirely, never letting it bid again', () => {
    const game = stakeGame([1, 2, 3]);
    placeBid(game, { seat: 1, amount: 100, seatScore: 500 });

    expect(passBid(game, 2)).toBe(true);
    expect(game.open?.stake?.turn).toEqual([3, 1]);
  });

  it('refuses when there is no open question', () => {
    const game = startGameRecord(pack, [1, 2]);

    expect(passBid(game, 1)).toBe(false);
  });
});

describe('setStake', () => {
  // Cinema's second Music cell (price 200) is the sample pack's stakeAll question.
  function stakeAllGame(seats: number[]) {
    const game = startGameRecord(pack, seats);
    pickShown(game, pack, { themeIndex: 1, questionIndex: 1 }, seats);
    return game;
  }

  it('accepts a stake from zero up to the seat own score', () => {
    const game = stakeAllGame([1, 2]);

    expect(setStake(game, { seat: 1, amount: 300, seatScore: 500 })).toBe(true);
    expect(game.open?.stakeAll).toEqual({ seats: [1, 2], pending: [2], stakes: { 1: 300 } });
  });

  it('accepts staking nothing at all', () => {
    const game = stakeAllGame([1, 2]);

    expect(setStake(game, { seat: 1, amount: 0, seatScore: 500 })).toBe(true);
    expect(game.open?.stakeAll?.stakes[1]).toBe(0);
  });

  it('refuses a stake above the seat own score', () => {
    const game = stakeAllGame([1, 2]);

    expect(setStake(game, { seat: 1, amount: 600, seatScore: 500 })).toBe(false);
  });

  it('refuses a negative stake', () => {
    const game = stakeAllGame([1, 2]);

    expect(setStake(game, { seat: 1, amount: -1, seatScore: 500 })).toBe(false);
  });

  it('refuses a seat that has already staked', () => {
    const game = stakeAllGame([1, 2]);
    setStake(game, { seat: 1, amount: 100, seatScore: 500 });

    expect(setStake(game, { seat: 1, amount: 200, seatScore: 500 })).toBe(false);
  });

  it('refuses a seat that was never part of this question', () => {
    const game = stakeAllGame([1, 2]);

    expect(setStake(game, { seat: 3, amount: 100, seatScore: 500 })).toBe(false);
  });

  it('refuses for a question that is not stakeAll', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);

    expect(setStake(game, { seat: 1, amount: 100, seatScore: 500 })).toBe(false);
  });

  it('starts per-seat judging once every seated seat has staked', () => {
    const game = stakeAllGame([1, 2]);
    setStake(game, { seat: 1, amount: 100, seatScore: 500 });

    expect(game.open?.allAnswer).toBeUndefined();

    setStake(game, { seat: 2, amount: 200, seatScore: 500 });

    expect(game.open?.allAnswer?.pending.slice().sort()).toEqual([1, 2]);
  });
});

describe('once the question is decided', () => {
  function openCell(cell: { themeIndex: number; questionIndex: number }, seats = [1, 2]) {
    const game = startGameRecord(pack, seats);
    pickShown(game, pack, cell, seats);
    return game;
  }

  it('refuses to hand a secret question to anyone', () => {
    const game = openCell({ themeIndex: 0, questionIndex: 2 });
    giveUpQuestion(game, pack);

    expect(chooseAnswerer(game, 2)).toBe(false);
    expect(game.open?.race).toBeNull();
  });

  it('refuses to bid or pass in the auction', () => {
    const game = openCell({ themeIndex: 1, questionIndex: 0 });
    placeBid(game, { seat: 1, amount: 100, seatScore: 0 });
    giveUpQuestion(game, pack);

    expect(placeBid(game, { seat: 2, amount: 200, seatScore: 500 })).toBe(false);
    expect(passBid(game, 2)).toBe(false);
    expect(game.open?.race).toBeNull();
  });

  it('refuses a stake', () => {
    const game = openCell({ themeIndex: 1, questionIndex: 1 });
    giveUpQuestion(game, pack);

    expect(setStake(game, { seat: 1, amount: 0, seatScore: 0 })).toBe(false);
  });
});

describe('a cat with no question', () => {
  it('starts no answer clock when it is handed over: there is nothing to answer', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, SECRET_CELL, [1, 2]);
    const open = game.open;
    if (!open?.secretPrice) throw new Error('not a cat');
    open.kind = 'secretNoQuestion';
    open.secretPrice.chosen = 300;

    chooseAnswerer(game, 2, 1_000);

    expect(game.open?.race?.winnerSeat).toBe(2);
    expect(game.open?.answerDeadline).toBeNull();
  });
});

describe('startFloorClock', () => {
  const line = (value: string) =>
    ({ kind: 'text', value, source: 'inline', placement: 'screen', waitForFinish: true }) as const;

  function handedWithSteps() {
    const fixed = packWithSecretPrice(undefined);
    const game = startGameRecord(fixed, [1, 2]);
    pickShown(game, fixed, SECRET_CELL, [1, 2]);
    chooseAnswerer(game, 2, 1_000);
    if (game.open) game.open.prompt = [line('first'), line('then')];
    startSteps(game, 1_000);
    return game;
  }

  it('waits until the question has played through', () => {
    const game = handedWithSteps();

    const early = startFloorClock(game, ANSWER_SECONDS, 2_000);
    nextStep(game, 6_000);
    const due = startFloorClock(game, ANSWER_SECONDS, 6_000);

    expect(early).toBe(false);
    expect(due).toBe(true);
    expect(game.open?.answerDeadline).toBe(6_000 + ANSWER_SECONDS * 1000);
  });

  it('waits for a cat’s price to be chosen', () => {
    const game = handedSecret();
    startSteps(game, 2_000);

    expect(startFloorClock(game, ANSWER_SECONDS, 2_000)).toBe(false);
  });

  it('starts once, never again over a clock already running', () => {
    const game = handedWithSteps();
    nextStep(game, 6_000);
    startFloorClock(game, ANSWER_SECONDS, 6_000);

    expect(startFloorClock(game, ANSWER_SECONDS, 9_000)).toBe(false);
    expect(game.open?.answerDeadline).toBe(6_000 + ANSWER_SECONDS * 1000);
  });
});
