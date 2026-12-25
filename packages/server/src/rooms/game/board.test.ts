import { describe, expect, it } from 'vitest';
import { setCellPlayed } from './board.ts';
import { pack, pickShown } from './fixture.ts';
import { startGameRecord } from './record.ts';

const CELL = { themeIndex: 0, questionIndex: 1 };

describe('setCellPlayed', () => {
  it('takes an unplayed cell off the board', () => {
    const game = startGameRecord(pack, [1, 2]);

    expect(setCellPlayed(game, CELL, true)).toBe(true);
    expect(game.rounds[0]?.themes[0]?.questions[1]?.played).toBe(true);
    expect(game.rounds[0]?.themes[0]?.questions[1]?.opened).toBeUndefined();
  });

  it('puts a played cell back on the board', () => {
    const game = startGameRecord(pack, [1, 2]);
    setCellPlayed(game, CELL, true);

    expect(setCellPlayed(game, CELL, false)).toBe(true);
    expect(game.rounds[0]?.themes[0]?.questions[1]?.played).toBe(false);
  });

  it('refuses while a question is open', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);

    expect(setCellPlayed(game, CELL, true)).toBe(false);
  });

  it('refuses a cell that does not exist, or is already that way', () => {
    const game = startGameRecord(pack, [1, 2]);

    expect(setCellPlayed(game, { themeIndex: 9, questionIndex: 0 }, true)).toBe(false);
    expect(setCellPlayed(game, CELL, false)).toBe(false);
  });

  it('leaves a final alone: its themes are struck', () => {
    const game = startGameRecord(pack, [1, 2]);
    game.roundIndex = game.rounds.findIndex((round) => round.kind === 'final');

    expect(setCellPlayed(game, { themeIndex: 0, questionIndex: 0 }, true)).toBe(false);
  });
});
