import { describe, expect, it } from 'vitest';
import { pack, sequentialPack } from './fixture.ts';
import { boardFrom, gameViewOf, startGameRecord } from './record.ts';

describe('boardFrom', () => {
  it('marks a theme played in order on a normal round, never on the final', () => {
    const board = boardFrom(sequentialPack);

    expect(board[0]?.themes.map((theme) => theme.sequential)).toEqual([true, undefined]);
    expect(board[1]?.themes.every((theme) => theme.sequential === undefined)).toBe(true);
  });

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
      pausedSince: null,
      pausedFor: null,
      final: null,
      show: null,
      intro: game.intro,
      pickDeadline: null,
    });
  });
});
