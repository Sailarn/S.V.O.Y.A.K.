import { describe, expect, it } from 'vitest';
import type { OpenQuestion } from './game.ts';
import {
  contentOnScreen,
  moduleUnderway,
  optionsShown,
  presentationSteps,
  questionClocks,
  stepsRemain,
} from './questionFlow.ts';

const text = (value: string) =>
  ({ kind: 'text', value, source: 'inline', placement: 'screen', waitForFinish: true }) as const;

const plain = {
  kind: 'simple',
  announcing: false,
  race: null,
  prompt: [text('a'), text('b')],
  step: 0,
} as const satisfies Partial<OpenQuestion>;

const rules = { thinkSeconds: 20, answerSeconds: 10 };

describe('contentOnScreen', () => {
  it('is up once the cell is no longer announced', () => {
    expect(contentOnScreen(plain)).toBe(true);
    expect(contentOnScreen({ ...plain, announcing: true })).toBe(false);
  });

  it('waits for a cat to be handed over and priced', () => {
    const cat = { ...plain, kind: 'secret' } as const;
    const price = { minimum: 100, maximum: 500, step: 0 };

    expect(contentOnScreen(cat)).toBe(false);
    const handed = { ...cat, race: { openedAt: 0, winnerSeat: 2 } };
    expect(contentOnScreen({ ...handed, secretPrice: { ...price, chosen: null } })).toBe(false);
    expect(contentOnScreen({ ...handed, secretPrice: { ...price, chosen: 300 } })).toBe(true);
  });

  it('waits for everyone to stake', () => {
    const stakes = { seats: [1, 2], stakes: {} };

    expect(contentOnScreen({ ...plain, stakeAll: { ...stakes, pending: [2] } })).toBe(false);
    expect(contentOnScreen({ ...plain, stakeAll: { ...stakes, pending: [] } })).toBe(true);
  });
});

const lettered = {
  ...plain,
  options: [
    { label: 'A', content: [text('Чад')] },
    { label: 'B', content: [text('Румыния')] },
  ],
};

describe('moduleUnderway', () => {
  const moduleCell = {
    ...plain,
    reveal: null,
    module: { ref: 'speed-round@0.1.0' },
  } as unknown as OpenQuestion;

  it('starts an ordinary module cell as soon as it is up', () => {
    expect(moduleUnderway(moduleCell)).toBe(true);
  });

  it("waits for a cat's hand-over before its module starts", () => {
    const cat = { ...moduleCell, kind: 'secretPublicPrice', secretPrice: { chosen: 200 } };

    expect(moduleUnderway(cat as OpenQuestion)).toBe(false);
    expect(moduleUnderway({ ...cat, race: { winnerSeat: 2 } } as OpenQuestion)).toBe(true);
  });

  it('is never under way for a cell that is not a module, nor once decided', () => {
    expect(moduleUnderway({ ...plain, reveal: null } as unknown as OpenQuestion)).toBe(false);
    expect(
      moduleUnderway({ ...moduleCell, reveal: { right: [] } } as unknown as OpenQuestion),
    ).toBe(false);
  });
});

describe('stepsRemain', () => {
  it('is true until the last step is up', () => {
    expect(stepsRemain(plain)).toBe(true);
    expect(stepsRemain({ ...plain, step: 1 })).toBe(false);
  });

  it('waits for every lettered choice to appear, after the content', () => {
    expect(stepsRemain({ ...lettered, step: 2 })).toBe(true);
    expect(stepsRemain({ ...lettered, step: 3 })).toBe(false);
  });
});

describe('presentationSteps', () => {
  it('is the content’s own steps, then one a choice', () => {
    expect(presentationSteps(plain)).toBe(2);
    expect(presentationSteps(lettered)).toBe(4);
  });
});

describe('optionsShown', () => {
  it('shows no choice while the content plays, then one more a step', () => {
    expect(optionsShown({ ...lettered, step: 1 })).toBe(0);
    expect(optionsShown({ ...lettered, step: 2 })).toBe(1);
    expect(optionsShown({ ...lettered, step: 3 })).toBe(2);
  });

  it('starts with the first choice when there is no content', () => {
    expect(optionsShown({ ...lettered, prompt: [], step: 0 })).toBe(1);
  });
});

describe('questionClocks', () => {
  it("is the room's own clocks by default", () => {
    expect(questionClocks({ kind: 'simple' }, rules)).toEqual({
      thinkSeconds: 20,
      answerSeconds: 10,
      winnerSeconds: 10,
    });
  });

  it("lets a question's own answer time replace both, but never the buzzer winner's", () => {
    expect(questionClocks({ kind: 'simple', answerSeconds: 45 }, rules)).toEqual({
      thinkSeconds: 45,
      answerSeconds: 45,
      winnerSeconds: 10,
    });
  });
});
