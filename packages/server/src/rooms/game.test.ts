import { parsePackage } from '@svoyak/siq';
import { SAMPLE_PACK_XML } from '@svoyak/siq/testing';
import { describe, expect, it } from 'vitest';
import { boardFrom, gameViewOf, pickQuestion, startGameRecord } from './game.ts';

const pack = parsePackage(SAMPLE_PACK_XML);

describe('boardFrom', () => {
  it('carries every round, theme and price, with nothing played yet', () => {
    const board = boardFrom(pack);

    expect(board.map((round) => round.name)).toEqual(['1', 'FINAL']);
    expect(board[0]?.kind).toBe('normal');
    expect(board[1]?.kind).toBe('final');
    expect(board[0]?.themes.map((theme) => theme.name)).toEqual(['Cinema', 'Music']);
    expect(board[0]?.themes[0]?.questions.map((question) => question.price)).toEqual([
      100, 200, 300, 400, 500,
    ]);
    expect(board.flatMap((round) => round.themes).flatMap((theme) => theme.questions)).toSatisfy(
      (questions: { played: boolean }[]) =>
        questions.every((question) => question.played === false),
    );
  });

  it('never carries the question itself, only its price', () => {
    const board = boardFrom(pack);

    for (const round of board) {
      for (const theme of round.themes) {
        for (const question of theme.questions) {
          expect(Object.keys(question).sort()).toEqual(['played', 'price']);
        }
      }
    }
  });
});

describe('startGameRecord', () => {
  it('gives the first turn to the lowest occupied seat', () => {
    const game = startGameRecord(pack, [3, 1, 2]);

    expect(game.pickerSeat).toBe(1);
    expect(game.roundIndex).toBe(0);
  });

  it('has nobody to pick when nobody is seated', () => {
    expect(startGameRecord(pack, []).pickerSeat).toBeNull();
  });
});

describe('gameViewOf', () => {
  it('is exactly what a client needs to draw the board', () => {
    const game = startGameRecord(pack, [2]);

    expect(gameViewOf(game)).toEqual({
      rounds: game.rounds,
      roundIndex: 0,
      pickerSeat: 2,
      open: null,
    });
  });
});

describe('pickQuestion', () => {
  it('opens an unplayed cell, carrying its prompt off the pack', () => {
    const game = startGameRecord(pack, [2]);

    expect(pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 })).toBe(true);
    expect(game.open).toEqual({
      themeIndex: 0,
      questionIndex: 0,
      prompt: pack.rounds[0]?.themes[0]?.questions[0]?.prompt,
    });
  });

  it('refuses a cell that is already played', () => {
    const game = startGameRecord(pack, [2]);
    const question = game.rounds[0]?.themes[0]?.questions[0];
    if (question) question.played = true;

    expect(pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 })).toBe(false);
    expect(game.open).toBeNull();
  });

  it('refuses a cell that does not exist', () => {
    const game = startGameRecord(pack, [2]);

    expect(pickQuestion(game, pack, { themeIndex: 99, questionIndex: 0 })).toBe(false);
    expect(game.open).toBeNull();
  });

  it('refuses a second pick while one is already open', () => {
    const game = startGameRecord(pack, [2]);
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 });

    expect(pickQuestion(game, pack, { themeIndex: 0, questionIndex: 1 })).toBe(false);
    expect(game.open).toMatchObject({ themeIndex: 0, questionIndex: 0 });
  });
});
