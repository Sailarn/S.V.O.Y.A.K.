import type { OpenQuestion } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { REQUEST } from '../roomFixture.ts';
import { pack, pickShown } from './fixture.ts';
import { readingOpensAt, stillReading, syncReading } from './reading.ts';
import { startGameRecord } from './record.ts';

const READ_ALOUD = { ...REQUEST.rules, partialText: true, readingSpeed: 10 };
const PLAIN = { themeIndex: 0, questionIndex: 0 };

/** The sample pack's first question, its text step on screen since 1000. */
function shownText(text = 'Twenty characters!!!'): OpenQuestion {
  const game = startGameRecord(pack, [1, 2]);
  pickShown(game, pack, PLAIN, [1, 2], 1_000);
  const open = game.open;
  if (!open) throw new Error('no question open');
  open.prompt = [
    { kind: 'text', source: 'inline', value: text, placement: 'screen', waitForFinish: true },
  ];
  open.step = 0;
  open.stepStartedAt = 1_000;
  open.stepUntil = null;
  delete open.reading;
  return open;
}

describe('syncReading', () => {
  it('reads the step’s text out at the room’s speed from when it came up', () => {
    const open = shownText();

    syncReading(open, READ_ALOUD);

    expect(open.reading).toEqual({ step: 0, startedAt: 1_000, until: 3_000 });
  });

  it('leaves the text whole when the room does not read it out', () => {
    const open = shownText();

    syncReading(open, REQUEST.rules);

    expect(open.reading).toBeUndefined();
  });

  it('starts again from a step shifted by a pause', () => {
    const open = shownText();
    syncReading(open, READ_ALOUD);

    open.stepStartedAt = 5_000;
    syncReading(open, READ_ALOUD);

    expect(open.reading).toEqual({ step: 0, startedAt: 5_000, until: 7_000 });
  });
});

describe('readingOpensAt', () => {
  it('opens the buzzers once the last step’s text is read out', () => {
    const open = shownText();
    syncReading(open, READ_ALOUD);

    expect(readingOpensAt(open)).toBe(3_000);
    expect(stillReading(open, 2_000)).toBe(true);
    expect(stillReading(open, 3_000)).toBe(false);
  });

  it('opens nothing once the race is already open', () => {
    const open = shownText();
    syncReading(open, READ_ALOUD);

    open.race = { winnerSeat: null } as OpenQuestion['race'];

    expect(readingOpensAt(open)).toBeNull();
  });
});
