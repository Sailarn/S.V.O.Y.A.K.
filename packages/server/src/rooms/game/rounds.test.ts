import { describe, expect, it } from 'vitest';
import { ANSWER_SECONDS, pack, pickShown, THINK_SECONDS } from './fixture.ts';
import { armBuzzers, resolveRace } from './race.ts';
import { startGameRecord } from './record.ts';
import { closeQuestion, gameEnded, jumpToRound, roundFinished } from './rounds.ts';
import { judgeAnswer } from './verdict.ts';

describe('closeQuestion', () => {
  it('returns to the board once the question is decided', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS);
    resolveRace(game, new Map([[1, 1_000]]), ANSWER_SECONDS);
    judgeAnswer(game, pack, [1, 2], { outcome: 'right' });

    expect(closeQuestion(game)).toBe(true);
    expect(game.open).toBeNull();
  });

  it('refuses while the question is still live', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);

    expect(closeQuestion(game)).toBe(false);
    expect(game.open).not.toBeNull();
  });

  it('refuses when there is no open question at all', () => {
    const game = startGameRecord(pack, [1, 2]);

    expect(closeQuestion(game)).toBe(false);
  });

  it('stays on the same round while it still has unplayed cells', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS);
    resolveRace(game, new Map([[1, 1_000]]), ANSWER_SECONDS);
    judgeAnswer(game, pack, [1, 2], { outcome: 'right' });

    closeQuestion(game);

    expect(game.roundIndex).toBe(0);
  });

  it('leaves an emptied round on the board, for its results to come up', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS);
    resolveRace(game, new Map([[1, 1_000]]), ANSWER_SECONDS);
    judgeAnswer(game, pack, [1, 2], { outcome: 'right' });
    for (const theme of game.rounds[0]?.themes ?? []) {
      for (const question of theme.questions) question.played = true;
    }

    closeQuestion(game);

    expect(game.roundIndex).toBe(0);
    expect(roundFinished(game)).toBe(true);
  });

  it('leaves the last round in place once its own board is empty too', () => {
    const game = startGameRecord(pack, [1, 2]);
    game.roundIndex = game.rounds.length - 1;
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    armBuzzers(game, THINK_SECONDS);
    resolveRace(game, new Map([[1, 1_000]]), ANSWER_SECONDS);
    judgeAnswer(game, pack, [1, 2], { outcome: 'right' });

    closeQuestion(game);

    expect(game.roundIndex).toBe(game.rounds.length - 1);
  });
});

describe('gameEnded', () => {
  it('is false while the current round still has unplayed cells', () => {
    const game = startGameRecord(pack, [1, 2]);
    game.roundIndex = game.rounds.length - 1;

    expect(gameEnded(game)).toBe(false);
  });

  it('is false once a round finishes if it is not the last one', () => {
    const game = startGameRecord(pack, [1, 2]);
    for (const theme of game.rounds[0]?.themes ?? []) {
      for (const question of theme.questions) question.played = true;
    }

    expect(gameEnded(game)).toBe(false);
  });

  it('is true once the last round has nothing left to play', () => {
    const game = startGameRecord(pack, [1, 2]);
    game.roundIndex = game.rounds.length - 1;
    for (const theme of game.rounds[game.roundIndex]?.themes ?? []) {
      for (const question of theme.questions) question.played = true;
    }

    expect(gameEnded(game)).toBe(true);
  });
});

describe('jumpToRound', () => {
  it('moves the board to another round, the final included', () => {
    const game = startGameRecord(pack, [1, 2]);

    expect(jumpToRound(game, 1)).toBe(true);
    expect(game.roundIndex).toBe(1);
  });

  it('goes back to an earlier round with its board exactly as it was left', () => {
    const game = startGameRecord(pack, [1, 2]);
    const firstRound = game.rounds[0];
    if (firstRound?.themes[0]?.questions[0]) firstRound.themes[0].questions[0].played = true;
    jumpToRound(game, 1);

    expect(jumpToRound(game, 0)).toBe(true);
    expect(game.rounds[0]?.themes[0]?.questions[0]?.played).toBe(true);
  });

  it('refuses while a question is open', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);

    expect(jumpToRound(game, 1)).toBe(false);
    expect(game.roundIndex).toBe(0);
  });

  it('refuses a round the pack does not have, or the one already on the board', () => {
    const game = startGameRecord(pack, [1, 2]);

    expect(jumpToRound(game, 5)).toBe(false);
    expect(jumpToRound(game, -1)).toBe(false);
    expect(jumpToRound(game, 0)).toBe(false);
  });
});
