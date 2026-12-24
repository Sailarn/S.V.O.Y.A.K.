import type { Pack } from '@svoyak/siq';
import { describe, expect, it } from 'vitest';
import {
  chooseStriker,
  nextFinalTheme,
  startFinal,
  strikeOrder,
  strikersNow,
  strikeTheme,
} from './final.ts';
import { pack } from './fixture.ts';
import { type GameRecord, gameViewOf, startGameRecord } from './record.ts';

/** The sample pack with a final of `count` one-question themes. */
function packWithFinal(count: number): Pack {
  const edited = structuredClone(pack);
  const final = edited.rounds[1];
  const theme = final?.themes[0];
  if (!final || !theme) throw new Error('the sample pack has no final');
  final.themes = Array.from({ length: count }, (_, index) => ({
    ...structuredClone(theme),
    name: `Theme ${index + 1}`,
  }));
  return edited;
}

function inFinal(finalPack: Pack): GameRecord {
  const game = startGameRecord(finalPack, [1, 2, 3]);
  game.roundIndex = 1;
  return game;
}

describe('strikeOrder', () => {
  it('lets the highest score strike last', () => {
    // Five themes, three finalists: four strikes, so the order starts at slot 0 and the
    // fourth strike (slot 0 again) falls to the leader.
    const order = strikeOrder(
      [
        { seat: 1, score: 300 },
        { seat: 2, score: 900 },
        { seat: 3, score: 600 },
      ],
      5,
    );

    expect(order).toEqual([[2], [1], [3]]);
  });

  it('gives tied players one shared turn each, for the host to settle', () => {
    const order = strikeOrder(
      [
        { seat: 1, score: 500 },
        { seat: 2, score: 500 },
      ],
      3,
    );

    expect(order).toEqual([
      [1, 2],
      [1, 2],
    ]);
  });
});

describe('startFinal', () => {
  it('seats the finalists and hands the first strike to its turn', () => {
    const game = inFinal(packWithFinal(5));

    expect(
      startFinal(game, pack, [
        { seat: 1, score: 300 },
        { seat: 2, score: 900 },
        { seat: 3, score: 600 },
      ]),
    ).toBe('striking');
    expect(game.final?.seats).toEqual([1, 2, 3]);
    expect(strikersNow(game)).toEqual([2]);
  });

  it('opens the one question straight away when the final has a single theme', () => {
    const game = inFinal(pack);

    expect(startFinal(game, pack, [{ seat: 1, score: 300 }])).toBe('question');
    expect(game.open?.kind).toBe('stakeAll');
    expect(game.open?.stakeAll?.seats).toEqual([1]);
  });

  it('has nobody to play it when nobody qualified', () => {
    expect(startFinal(inFinal(pack), pack, [])).toBe('nobody');
  });

  it('only starts on a final round, and only once', () => {
    const game = inFinal(packWithFinal(3));
    const finalists = [{ seat: 1, score: 100 }];

    expect(startFinal(startGameRecord(pack, [1]), pack, finalists)).toBe('none');
    startFinal(game, pack, finalists);
    expect(startFinal(game, pack, finalists)).toBe('none');
  });
});

describe('strikeTheme', () => {
  const finalists = [
    { seat: 1, score: 300 },
    { seat: 2, score: 900 },
    { seat: 3, score: 600 },
  ];

  it("takes a theme off the board on the striker's own turn, then passes the turn", () => {
    const finalPack = packWithFinal(5);
    const game = inFinal(finalPack);
    startFinal(game, finalPack, finalists);

    expect(strikeTheme(game, finalPack, { striker: 2, themeIndex: 0 })).toBe(true);
    expect(game.rounds[1]?.themes[0]?.questions.every((cell) => cell.played)).toBe(true);
    // Struck, not played: the end screen leaves it out of the questions played.
    expect(game.rounds[1]?.themes[0]?.questions.some((cell) => cell.opened)).toBe(false);
    expect(strikersNow(game)).toEqual([1]);
  });

  it('refuses a strike out of turn, or of a theme already struck', () => {
    const finalPack = packWithFinal(5);
    const game = inFinal(finalPack);
    startFinal(game, finalPack, finalists);

    expect(strikeTheme(game, finalPack, { striker: 1, themeIndex: 0 })).toBe(false);
    strikeTheme(game, finalPack, { striker: 2, themeIndex: 0 });
    expect(strikeTheme(game, finalPack, { striker: 1, themeIndex: 0 })).toBe(false);
  });

  it('keeps whose turn each theme was struck on, the host’s strike for a player too', () => {
    const finalPack = packWithFinal(5);
    const game = inFinal(finalPack);
    startFinal(game, finalPack, finalists);

    strikeTheme(game, finalPack, { striker: 2, themeIndex: 0 });
    strikeTheme(game, finalPack, { striker: 'host', themeIndex: 3 });

    expect(gameViewOf(game).final?.struckBy).toEqual({ 0: 2, 3: 1 });
  });

  it('lets the host strike on whoever has the turn', () => {
    const finalPack = packWithFinal(5);
    const game = inFinal(finalPack);
    startFinal(game, finalPack, finalists);

    expect(strikeTheme(game, finalPack, { striker: 'host', themeIndex: 3 })).toBe(true);
  });

  it('opens the last theme left as everyone-stakes for the finalists', () => {
    const finalPack = packWithFinal(3);
    const game = inFinal(finalPack);
    startFinal(game, finalPack, finalists);

    strikeTheme(game, finalPack, { striker: 'host', themeIndex: 0 });
    strikeTheme(game, finalPack, { striker: 'host', themeIndex: 2 });

    expect(game.open).toMatchObject({ themeIndex: 1, questionIndex: 0, kind: 'stakeAll' });
    expect(game.open?.stakeAll?.seats).toEqual([1, 2, 3]);
  });
});

describe('chooseStriker', () => {
  it('lets the host settle a tied turn, which the tie partner then takes next', () => {
    const finalPack = packWithFinal(3);
    const game = inFinal(finalPack);
    startFinal(game, finalPack, [
      { seat: 1, score: 500 },
      { seat: 2, score: 500 },
    ]);

    expect(strikeTheme(game, finalPack, { striker: 1, themeIndex: 0 })).toBe(false);
    expect(chooseStriker(game, 2)).toBe(true);
    expect(strikersNow(game)).toEqual([2]);
    strikeTheme(game, finalPack, { striker: 2, themeIndex: 0 });
    expect(strikersNow(game)).toEqual([1]);
  });

  it('refuses a seat not among those tied for the turn', () => {
    const finalPack = packWithFinal(3);
    const game = inFinal(finalPack);
    startFinal(game, finalPack, [
      { seat: 1, score: 500 },
      { seat: 2, score: 500 },
    ]);

    expect(chooseStriker(game, 3)).toBe(false);
  });
});

describe('nextFinalTheme', () => {
  const finalists = [
    { seat: 1, score: 300 },
    { seat: 2, score: 900 },
  ];

  /** Plays the final's open question to its end: revealed, and its cell spent. */
  function playOpen(game: GameRecord): void {
    const open = game.open;
    const cell = open && game.rounds[1]?.themes[open.themeIndex]?.questions[open.questionIndex];
    if (cell) cell.played = true;
    game.open = null;
  }

  it('brings the struck themes back once the theme struck down to is played', () => {
    const finalPack = packWithFinal(3);
    const game = inFinal(finalPack);
    startFinal(game, finalPack, finalists);
    strikeTheme(game, finalPack, { striker: 'host', themeIndex: 0 });
    strikeTheme(game, finalPack, { striker: 'host', themeIndex: 2 });
    playOpen(game);

    expect(nextFinalTheme(game, finalPack, finalists)).toBe('striking');
    expect(game.rounds[1]?.themes.map((theme) => theme.questions[0]?.played)).toEqual([
      false,
      true,
      false,
    ]);
    expect(gameViewOf(game).final?.struckBy).toEqual({});
    expect(strikersNow(game)).toHaveLength(1);
  });

  it('opens the last theme left straight away', () => {
    const finalPack = packWithFinal(2);
    const game = inFinal(finalPack);
    startFinal(game, finalPack, finalists);
    strikeTheme(game, finalPack, { striker: 'host', themeIndex: 0 });
    playOpen(game);

    expect(nextFinalTheme(game, finalPack, finalists)).toBe('question');
    expect(game.open).toMatchObject({ themeIndex: 0, kind: 'stakeAll' });
  });

  it('is over once every theme has been played, or nobody is left to play', () => {
    const finalPack = packWithFinal(2);
    const game = inFinal(finalPack);
    startFinal(game, finalPack, finalists);
    strikeTheme(game, finalPack, { striker: 'host', themeIndex: 0 });
    playOpen(game);
    const noFinalists = structuredClone(game);

    expect(nextFinalTheme(noFinalists, finalPack, [])).toBe('over');
    nextFinalTheme(game, finalPack, finalists);
    playOpen(game);
    expect(nextFinalTheme(game, finalPack, finalists)).toBe('over');
  });
});
