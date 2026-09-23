import { describe, expect, it } from 'vitest';
import { pack } from './fixture.ts';
import { pickQuestion } from './pick.ts';
import { startGameRecord } from './record.ts';

describe('pickQuestion', () => {
  it('opens an unplayed cell, carrying its prompt off the pack', () => {
    const game = startGameRecord(pack, [2]);

    expect(pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [2], 1_000)).toBe(true);
    expect(game.open).toEqual({
      themeIndex: 0,
      questionIndex: 0,
      kind: 'simple',
      prompt: pack.rounds[0]?.themes[0]?.questions[0]?.prompt,
      shownAt: 1_000,
      race: null,
      lockedOut: [],
      falseStarts: [],
      wrongLabels: [],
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

    expect(game.open?.stakeAll).toEqual({ pending: [1, 2, 3], stakes: {} });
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
});
