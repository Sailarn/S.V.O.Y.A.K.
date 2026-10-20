import { describe, expect, it } from 'vitest';
import { pack, pickShown } from './fixture.ts';
import { pickQuestion, showQuestion } from './pick.ts';
import { startGameRecord } from './record.ts';
import { closeQuestion, nextInTurn } from './rounds.ts';
import { judgeAnswer } from './verdict.ts';

const SEATS = [1, 2, 3];
const FIRST_CELL = { themeIndex: 0, questionIndex: 0 };

function turnGame() {
  const game = startGameRecord(pack, SEATS, { turnTaking: true });
  game.pickerSeat = 1;
  return game;
}

describe('a turn-taking game', () => {
  it("plays an ordinary question as the picker's own, no risk, already theirs to answer", () => {
    const game = turnGame();

    pickQuestion(game, pack, FIRST_CELL, SEATS);

    expect(game.open?.kind).toBe('noRisk');
    expect(game.open?.turn).toBe(true);
    expect(game.open?.race?.winnerSeat).toBe(1);
  });

  it('shows no no-risk card before each question: every question of the game is one', () => {
    const game = turnGame();
    pickQuestion(game, pack, FIRST_CELL, SEATS);

    showQuestion(game);

    expect(game.open?.announcing).toBe(false);
  });

  it('passes the turn to the next seat after the question, right answer or not', () => {
    const game = turnGame();
    pickShown(game, pack, FIRST_CELL, SEATS);
    judgeAnswer(game, pack, SEATS, { outcome: 'right' });

    closeQuestion(game, SEATS);

    expect(game.pickerSeat).toBe(2);
  });

  it('leaves a classic game to give the turn to whoever answered right', () => {
    const game = startGameRecord(pack, SEATS);
    game.pickerSeat = 1;

    pickQuestion(game, pack, FIRST_CELL, SEATS);

    expect(game.open?.kind).toBe('simple');
    expect(game.open?.turn).toBeUndefined();
  });
});

describe('nextInTurn', () => {
  it('goes round the table in seat order, back to the first after the last', () => {
    expect(nextInTurn([3, 1, 2], 1)).toBe(2);
    expect(nextInTurn([3, 1, 2], 3)).toBe(1);
  });

  it('skips a seat nobody sits in any more', () => {
    expect(nextInTurn([1, 4], 2)).toBe(4);
  });

  it('starts from the first seat when nobody had the turn', () => {
    expect(nextInTurn([2, 5], null)).toBe(2);
  });
});
