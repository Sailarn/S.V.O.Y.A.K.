import type { Pack } from '@svoyak/siq';
import { describe, expect, it } from 'vitest';
import { ANSWER_SECONDS, pack, pickShown, THINK_SECONDS } from './fixture.ts';
import { answerPoint, judgePoints } from './points.ts';
import { armBuzzers, resolveRace } from './race.ts';
import { startGameRecord } from './record.ts';
import { openWriting, submitAnswer } from './writing.ts';

const PICTURE = {
  kind: 'image',
  value: 'boat.png',
  source: 'pack',
  placement: 'screen',
  waitForFinish: true,
} as const;

/** The sample pack with one cell made a picture-point question: the right spot in the
 *  middle of a square picture, 5% each way. */
function withPoint(cell: { themeIndex: number; questionIndex: number }, edit = {}): Pack {
  const edited = structuredClone(pack);
  const question = edited.rounds[0]?.themes[cell.themeIndex]?.questions[cell.questionIndex];
  if (question) {
    Object.assign(question, {
      prompt: [PICTURE],
      right: ['0.5,0.5,1'],
      point: { deviation: 0.05 },
      ...edit,
    });
  }
  return edited;
}

const PLAIN = { themeIndex: 0, questionIndex: 0 };
// Cinema's fifth cell is the sample pack's forAll question.
const EVERYONE = { themeIndex: 0, questionIndex: 4 };

function raceWonBy(source: Pack, seat: number, seats = [1, 2]) {
  const game = startGameRecord(source, seats);
  pickShown(game, source, PLAIN, seats);
  armBuzzers(game, THINK_SECONDS, 1_000);
  resolveRace(game, new Map([[seat, 1_100]]), ANSWER_SECONDS, 1_100);
  return game;
}

describe('a picture-point question as it opens', () => {
  it('carries its tolerance and the picture’s ratio, no taps yet', () => {
    const source = withPoint(PLAIN);
    const game = startGameRecord(source, [1, 2]);

    pickShown(game, source, PLAIN, [1, 2]);

    expect(game.open?.point).toEqual({ tolerance: 0.05, ratio: 1, taps: [] });
  });

  it('is flagged to play as a plain one when its pack broke it', () => {
    const noPicture = withPoint(PLAIN, { prompt: [] });
    const noSpot = withPoint(PLAIN, { right: ['the boat'] });
    const first = startGameRecord(noPicture, [1, 2]);
    const second = startGameRecord(noSpot, [1, 2]);

    pickShown(first, noPicture, PLAIN, [1, 2]);
    pickShown(second, noSpot, PLAIN, [1, 2]);

    expect(first.open).toMatchObject({ pointBroken: true });
    expect(first.open?.point).toBeUndefined();
    expect(second.open).toMatchObject({ pointBroken: true });
  });
});

describe('answerPoint', () => {
  it('scores a tap within the tolerance, and shows the right spot', () => {
    const source = withPoint(PLAIN);
    const game = raceWonBy(source, 2);

    const result = answerPoint(game, source, [1, 2], {
      seat: 2,
      spot: { x: 0.52, y: 0.49 },
      now: 2_000,
    });

    expect(result).toMatchObject({ winnerSeat: 2, correct: true });
    expect(game.open?.reveal?.point).toEqual({ x: 0.5, y: 0.5 });
    expect(game.open?.point?.taps).toEqual([{ seat: 2, x: 0.52, y: 0.49, right: true }]);
  });

  it('keeps a wrong tap up and reopens the question for the rest', () => {
    const source = withPoint(PLAIN);
    const game = raceWonBy(source, 1, [1, 2, 3]);

    const result = answerPoint(game, source, [1, 2, 3], {
      seat: 1,
      spot: { x: 0.9, y: 0.1 },
      now: 2_000,
    });

    expect(result?.correct).toBe(false);
    expect(game.open?.reveal).toBeNull();
    expect(game.open?.point?.taps).toEqual([{ seat: 1, x: 0.9, y: 0.1, right: false }]);
  });

  it('refuses a seat not holding the floor', () => {
    const source = withPoint(PLAIN);
    const game = raceWonBy(source, 1);

    expect(
      answerPoint(game, source, [1, 2], { seat: 2, spot: { x: 0.5, y: 0.5 }, now: 2_000 }),
    ).toBeNull();
  });
});

describe('judgePoints', () => {
  const AFTER = 1_000 + ANSWER_SECONDS * 1000;

  function writtenBy(spots: Record<number, string>) {
    const source = withPoint(EVERYONE);
    const game = startGameRecord(source, [1, 2, 3]);
    pickShown(game, source, EVERYONE, [1, 2, 3]);
    openWriting(game, ANSWER_SECONDS, 1_000);
    for (const [seat, text] of Object.entries(spots)) {
      submitAnswer(game, { seat: Number(seat), text, now: 2_000 });
    }
    return { source, game };
  }

  it('judges every seat by the tolerance at once, no spot being a wrong one', () => {
    const { source, game } = writtenBy({ 1: '0.51,0.5', 2: '0.1,0.1' });

    const verdicts = judgePoints(game, source, AFTER);

    expect(verdicts.map(({ seat, outcome }) => [seat, outcome])).toEqual([
      [1, 'right'],
      [2, 'wrong'],
      [3, 'wrong'],
    ]);
    expect(game.open?.reveal?.point).toEqual({ x: 0.5, y: 0.5 });
    expect(game.open?.point?.taps.map((tap) => tap.seat)).toEqual([1, 2]);
  });

  it('waits for the writing to be over', () => {
    const { source, game } = writtenBy({ 1: '0.51,0.5' });

    expect(judgePoints(game, source, 2_500)).toEqual([]);
    expect(game.open?.allAnswer?.pending).toEqual([1, 2, 3]);
  });
});
