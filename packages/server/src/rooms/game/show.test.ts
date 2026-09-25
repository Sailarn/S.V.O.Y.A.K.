import { describe, expect, it } from 'vitest';
import { pack } from './fixture.ts';
import { startGameRecord } from './record.ts';
import {
  advanceShow,
  chooseFirst,
  GAME_THEMES_MS,
  holdShow,
  ROUND_MS,
  ROUND_THEME_MS,
  startRoundEnd,
  startShow,
} from './show.ts';

const EVEN = [
  { seat: 1, score: 0 },
  { seat: 2, score: 0 },
];

function atStep(step: 'package' | 'gameThemes' | 'round' | 'roundThemes') {
  const game = startGameRecord(pack, [1, 2]);
  startShow(game, 1_000);
  const order = ['package', 'gameThemes', 'round', 'roundThemes'];
  for (let index = 0; index < order.indexOf(step); index += 1) advanceShow(game, EVEN, 1_000);
  return game;
}

describe('the show', () => {
  it('opens with the pack, and waits there for the host', () => {
    const game = startGameRecord(pack, [1, 2]);

    startShow(game, 1_000);

    expect(game.show).toMatchObject({
      step: 'package',
      startedAt: 1_000,
      until: null,
    });
  });

  it('lists every theme of the game next — longer the more there are', () => {
    const game = atStep('gameThemes');
    const themes = game.intro.themes.length;

    expect(game.intro.themes).toEqual(['Cinema', 'Music', 'History']);
    expect(game.show).toMatchObject({
      step: 'gameThemes',
      until:
        1_000 +
        Math.max(GAME_THEMES_MS.minimum, GAME_THEMES_MS.base + GAME_THEMES_MS.perTheme * themes),
    });
  });

  it('then announces the round, then its themes one by one', () => {
    expect(atStep('round').show).toMatchObject({ step: 'round', until: 1_000 + ROUND_MS });
    expect(atStep('roundThemes').show).toMatchObject({
      step: 'roundThemes',
      until: 1_000 + ROUND_THEME_MS * 2,
    });
  });

  it('asks the host who picks first when the lowest scores are tied', () => {
    const game = atStep('roundThemes');

    expect(advanceShow(game, EVEN, 1_000)).toBe('continued');
    expect(game.show).toMatchObject({ step: 'chooseFirst', until: null, candidates: [1, 2] });
  });

  it('gives the first pick to the lowest score by itself when nobody is tied with it', () => {
    const game = atStep('roundThemes');

    const next = advanceShow(
      game,
      [
        { seat: 1, score: 500 },
        { seat: 2, score: -100 },
      ],
      1_000,
    );

    expect(next).toBe('board');
    expect(game.show).toBeNull();
    expect(game.pickerSeat).toBe(2);
  });

  it('holds a round’s results until the host moves on, then announces the next round', () => {
    const game = startGameRecord(pack, [1, 2]);
    startRoundEnd(game, 1_000);

    const results = game.show;
    const next = advanceShow(game, EVEN, 2_000);

    expect(results).toMatchObject({ step: 'roundEnd', until: null });
    expect(next).toBe('continued');
    expect(game.roundIndex).toBe(1);
    expect(game.show?.step).toBe('round');
  });

  it('hands a final round over to its own striking instead', () => {
    const game = startGameRecord(pack, [1, 2]);
    startRoundEnd(game, 1_000);
    advanceShow(game, EVEN, 1_000);
    advanceShow(game, EVEN, 1_000);

    expect(advanceShow(game, EVEN, 1_000)).toBe('final');
    expect(game.show).toBeNull();
  });

  it('never moves on from choosing who picks first by itself', () => {
    const game = atStep('roundThemes');
    advanceShow(game, EVEN, 1_000);

    expect(advanceShow(game, EVEN, 99_000)).toBe('none');
    expect(game.show?.step).toBe('chooseFirst');
  });
});

describe('chooseFirst', () => {
  it("gives the host's choice the first pick and brings up the board", () => {
    const game = atStep('roundThemes');
    advanceShow(game, EVEN, 1_000);

    expect(chooseFirst(game, 2)).toBe(true);
    expect(game.pickerSeat).toBe(2);
    expect(game.show).toBeNull();
  });

  it('refuses a seat not among the lowest scores, or when nobody is being chosen', () => {
    const game = atStep('roundThemes');

    expect(chooseFirst(game, 1)).toBe(false);
    advanceShow(game, EVEN, 1_000);
    expect(chooseFirst(game, 3)).toBe(false);
  });

  it('holds its card through a pause, start and end alike', () => {
    const game = atStep('round');
    const show = game.show;

    holdShow(show, 5_000);

    expect(show).toMatchObject({ startedAt: 6_000, until: 6_000 + ROUND_MS });
  });
});
