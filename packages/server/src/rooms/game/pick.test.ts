import { describe, expect, it } from 'vitest';
import { setCellPlayed } from './board.ts';
import { pack, packWithSecretPrice, SECRET_CELL, sequentialPack } from './fixture.ts';
import { pickQuestion, showQuestion } from './pick.ts';
import { hostAnswerOf } from './questionOpening.ts';
import { startGameRecord } from './record.ts';

describe('pickQuestion', () => {
  it('refuses a question waiting its turn in a theme played in order, and opens it after', () => {
    const game = startGameRecord(sequentialPack, [2]);
    const second = { themeIndex: 0, questionIndex: 1 };

    const early = pickQuestion(game, sequentialPack, second, [2]);
    setCellPlayed(game, { themeIndex: 0, questionIndex: 0 }, true);
    const inTurn = pickQuestion(game, sequentialPack, second, [2]);

    expect(early).toBe(false);
    expect(inTurn).toBe(true);
  });

  it('opens an unplayed cell, carrying its prompt off the pack', () => {
    const game = startGameRecord(pack, [2]);

    expect(pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2], 1_000)).toBe(true);
    expect(game.open).toEqual({
      themeIndex: 0,
      questionIndex: 0,
      kind: 'simple',
      prompt: pack.rounds[0]?.themes[0]?.questions[0]?.prompt,
      hostAnswer: expect.objectContaining({ right: expect.any(Array) }),
      announcing: true,
      kindAnnounced: false,
      step: 0,
      playback: { playing: false, at: 0, anchoredAt: 1_000, heldSince: null },
      answerPlayback: null,
      stepStartedAt: null,
      stepUntil: null,
      shownAt: 1_000,
      race: null,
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
    });
  });

  it('carries the pack own kind through, whatever it is', () => {
    const game = startGameRecord(pack, [2]);

    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 3 }, [2]);

    expect(game.open?.kind).toBe('noRisk');
  });

  it('carries the pack lettered options through, when it offers them', () => {
    const game = startGameRecord(pack, [2]);

    pickQuestion(game, pack, { themeIndex: 1, questionIndex: 2 }, [2]);

    expect(game.open?.options).toEqual(pack.rounds[0]?.themes[1]?.questions[2]?.options);
    expect(game.open?.options).not.toBeUndefined();
  });

  it('leaves options out entirely for a question that has none', () => {
    const game = startGameRecord(pack, [2]);

    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);

    expect(game.open).not.toHaveProperty('options');
  });

  it('opens a stake question with an auction, picker first, no bid yet', () => {
    const game = startGameRecord(pack, [3, 1, 2]);

    pickQuestion(game, pack, { themeIndex: 1, questionIndex: 0 }, [3, 1, 2]);

    expect(game.open?.stake).toEqual({
      turn: [1, 2, 3],
      highBid: null,
      highBidder: null,
      minimum: 100,
      maximum: 1_000,
      step: 100,
    });
  });

  it('leaves stake out entirely for a question that is not an auction', () => {
    const game = startGameRecord(pack, [2]);

    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);

    expect(game.open).not.toHaveProperty('stake');
  });

  it('opens a forAll question with every seated seat pending', () => {
    const game = startGameRecord(pack, [1, 2, 3]);

    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 4 }, [1, 2, 3]);

    expect(game.open?.allAnswer).toEqual({ pending: [1, 2, 3] });
  });

  it('leaves allAnswer out entirely for a question that is not forAll', () => {
    const game = startGameRecord(pack, [2]);

    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);

    expect(game.open).not.toHaveProperty('allAnswer');
  });

  it('opens a stakeAll question with every seated seat pending, no stakes yet', () => {
    const game = startGameRecord(pack, [1, 2, 3]);

    pickQuestion(game, pack, { themeIndex: 1, questionIndex: 1 }, [1, 2, 3]);

    expect(game.open?.stakeAll).toEqual({ seats: [1, 2, 3], pending: [1, 2, 3], stakes: {} });
  });

  it('leaves stakeAll out entirely for a question that is not stakeAll', () => {
    const game = startGameRecord(pack, [2]);

    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);

    expect(game.open).not.toHaveProperty('stakeAll');
  });

  it('refuses a cell that is already played', () => {
    const game = startGameRecord(pack, [2]);
    const question = game.rounds[0]?.themes[0]?.questions[0];
    if (question) question.played = true;

    expect(pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2])).toBe(false);
    expect(game.open).toBeNull();
  });

  it('refuses a cell that does not exist', () => {
    const game = startGameRecord(pack, [2]);

    expect(pickQuestion(game, pack, { themeIndex: 99, questionIndex: 0 }, [2])).toBe(false);
    expect(game.open).toBeNull();
  });

  it('refuses a second pick while one is already open', () => {
    const game = startGameRecord(pack, [2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2]);

    expect(pickQuestion(game, pack, { themeIndex: 0, questionIndex: 1 }, [2])).toBe(false);
    expect(game.open).toMatchObject({ themeIndex: 0, questionIndex: 0 });
  });

  describe('a secret question price', () => {
    function secretPriceFor(secretPack: typeof pack) {
      const game = startGameRecord(secretPack, [1, 2]);
      pickQuestion(game, secretPack, SECRET_CELL, [1, 2]);
      return game.open?.secretPrice;
    }

    it("offers the round's own lowest or highest price when the pack says 0 to 0", () => {
      expect(secretPriceFor(pack)).toEqual({ minimum: 100, maximum: 500, step: 400, chosen: null });
    });

    it("carries the pack's own range through, to be chosen", () => {
      const ranged = packWithSecretPrice({ minimum: 500, maximum: 1000, step: 0 });

      expect(secretPriceFor(ranged)).toEqual({
        minimum: 500,
        maximum: 1000,
        step: 0,
        chosen: null,
      });
    });

    it('fixes a price the pack names exactly', () => {
      const fixed = packWithSecretPrice({ minimum: 700, maximum: 700, step: 0 });

      expect(secretPriceFor(fixed)).toEqual({ minimum: 700, maximum: 700, step: 0, chosen: 700 });
    });

    it('keeps the board price when the pack names no price at all', () => {
      expect(secretPriceFor(packWithSecretPrice(undefined))).toEqual({
        minimum: 300,
        maximum: 300,
        step: 0,
        chosen: 300,
      });
    });

    it('leaves it out entirely for a question that is not secret', () => {
      const game = startGameRecord(pack, [1, 2]);
      pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);

      expect(game.open).not.toHaveProperty('secretPrice');
    });
  });
});

describe('showQuestion', () => {
  it('moves on from the theme and price to the question, from this moment', () => {
    const game = startGameRecord(pack, [2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2], 1_000);

    expect(showQuestion(game, 4_000)).toBe(true);
    expect(game.open).toMatchObject({ announcing: false, shownAt: 4_000 });
  });

  it('refuses once the question is already up', () => {
    const game = startGameRecord(pack, [2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2], 1_000);
    showQuestion(game, 4_000);

    expect(showQuestion(game, 5_000)).toBe(false);
    expect(game.open?.shownAt).toBe(4_000);
  });
});

describe("an auction's own bids", () => {
  it("rise in SIGame's step when the pack sets no range: a power of ten from the round's lowest price", () => {
    const plain = structuredClone(pack);
    const auction = plain.rounds[0]?.themes[1]?.questions[0];
    if (!auction) throw new Error('no auction in the sample pack');
    delete auction.stake;
    const game = startGameRecord(plain, [1, 2]);

    pickQuestion(game, plain, { themeIndex: 1, questionIndex: 0 }, [1, 2]);

    expect(game.open?.stake).toMatchObject({ minimum: auction.price, maximum: null, step: 100 });
  });
});

describe('hostAnswerOf', () => {
  const text = (value: string) =>
    ({ kind: 'text', value, source: 'inline', placement: 'screen', waitForFinish: true }) as const;
  const video = { ...text('b.mp4'), kind: 'video' } as const;
  const question = { price: 100, kind: 'simple' as const, prompt: [], wrong: [] };

  it('says the short answer, then the detailed answer’s words, each once, no clip', () => {
    const lines = hostAnswerOf({
      ...question,
      right: ['Зробиться скріншот'],
      answerContent: [text('Зробиться скріншот'), video, text('Як у грі')],
    });

    expect(lines.right).toEqual(['Зробиться скріншот', 'Як у грі']);
  });

  it('lists the pack’s wrong answers, not to be accepted', () => {
    const lines = hostAnswerOf({
      ...question,
      right: ['Морской лев'],
      wrong: ['Морской котик', ' Морской котик '],
      answerContent: [],
    });

    expect(lines).toEqual({ right: ['Морской лев'], wrong: ['Морской котик'] });
  });

  it('names a right letter with its own words', () => {
    const lines = hostAnswerOf({
      ...question,
      right: ['B'],
      answerContent: [],
      options: [
        { label: 'A', content: [text('Чад')] },
        { label: 'B', content: [text('Румыния')] },
      ],
    });

    expect(lines.right).toEqual(['B — Румыния']);
  });

  it('gives a picture-point question’s spot as a spot, with the place’s name', () => {
    const lines = hostAnswerOf({
      ...question,
      right: ['0.6594,0.939,1.4545'],
      answerContent: [text('Ластівчине гніздо')],
      point: { deviation: 0.07 },
    });

    expect(lines).toEqual({
      right: ['Ластівчине гніздо'],
      wrong: [],
      spot: { x: 0.6594, y: 0.939, ratio: 1.4545 },
    });
  });
});
