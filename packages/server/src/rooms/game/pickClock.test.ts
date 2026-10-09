import { PICK_SECONDS } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { pack, sequentialPack } from './fixture.ts';
import { awaitsPick, randomUnplayedCell, setPicker, syncPickDeadline } from './pickClock.ts';
import { startGameRecord } from './record.ts';

describe('awaitsPick', () => {
  it('is true on a board with somebody to pick', () => {
    const game = startGameRecord(pack, [1, 2]);

    expect(awaitsPick(game)).toBe(true);
  });

  it('is false while the show runs', () => {
    const game = startGameRecord(pack, [1, 2]);
    game.show = { step: 'round', startedAt: 0, until: 1, candidates: [] };

    expect(awaitsPick(game)).toBe(false);
  });

  it('is false with nobody to pick', () => {
    const game = startGameRecord(pack, []);

    expect(awaitsPick(game)).toBe(false);
  });
});

describe('syncPickDeadline', () => {
  it('starts the clock when the board starts waiting', () => {
    const game = startGameRecord(pack, [1, 2]);

    syncPickDeadline(game, true, 1_000);

    expect(game.pickDeadline).toBe(1_000 + PICK_SECONDS * 1000);
  });

  it('leaves a running clock alone', () => {
    const game = startGameRecord(pack, [1, 2]);
    syncPickDeadline(game, true, 1_000);

    syncPickDeadline(game, true, 9_000);

    expect(game.pickDeadline).toBe(1_000 + PICK_SECONDS * 1000);
  });

  it('clears it once the board stops waiting', () => {
    const game = startGameRecord(pack, [1, 2]);
    syncPickDeadline(game, true, 1_000);

    syncPickDeadline(game, false, 2_000);

    expect(game.pickDeadline).toBeNull();
  });
});

describe('randomUnplayedCell', () => {
  it('picks among the cells still on the board', () => {
    const game = startGameRecord(pack, [1, 2]);
    for (const theme of game.rounds[0]?.themes ?? []) {
      for (const question of theme.questions) question.played = true;
    }
    const last = game.rounds[0]?.themes[1]?.questions[2];
    if (last) last.played = false;

    expect(randomUnplayedCell(game, () => 0.99)).toEqual({ themeIndex: 1, questionIndex: 2 });
  });

  it('draws only from questions open now, not those waiting their turn', () => {
    const game = startGameRecord(sequentialPack, [1, 2]);
    for (const theme of game.rounds[0]?.themes ?? []) {
      for (const question of theme.questions) question.played = true;
    }
    const cinema = game.rounds[0]?.themes[0]?.questions ?? [];
    for (const question of cinema.slice(1, 3)) question.played = false;

    expect(randomUnplayedCell(game, () => 0.99)).toEqual({ themeIndex: 0, questionIndex: 1 });
  });

  it('is null once the board is empty', () => {
    const game = startGameRecord(pack, [1, 2]);
    for (const theme of game.rounds[0]?.themes ?? []) {
      for (const question of theme.questions) question.played = true;
    }

    expect(randomUnplayedCell(game)).toBeNull();
  });
});

describe('setPicker', () => {
  it('gives the turn to another seat, its clock starting over', () => {
    const game = startGameRecord(pack, [1, 2]);
    syncPickDeadline(game, true, 1_000);

    expect(setPicker(game, 2, [1, 2])).toBe(true);
    expect(game.pickerSeat).toBe(2);
    expect(game.pickDeadline).toBeNull();
  });

  it('refuses a seat nobody sits in', () => {
    const game = startGameRecord(pack, [1, 2]);

    expect(setPicker(game, 3, [1, 2])).toBe(false);
    expect(game.pickerSeat).toBe(1);
  });
});
