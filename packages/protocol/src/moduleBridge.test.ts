import { describe, expect, it } from 'vitest';
import {
  checkFromModule,
  MODULE_INPUT_MAX_BYTES,
  MODULE_VIEW_MAX_BYTES,
  readFromModule,
} from './moduleBridge.ts';

describe('readFromModule', () => {
  it("takes the brain's views, a player's input, a timer and a result as the spec writes them", () => {
    expect(
      readFromModule({ t: 'show', views: { all: { index: 2 }, host: { answer: 'Лісабон' } } }),
    ).toBeTruthy();
    expect(readFromModule({ t: 'input', data: { answer: 'Лісабон' } })).toBeTruthy();
    expect(readFromModule({ t: 'timer', action: 'start', name: 'set', ms: 60_000 })).toBeTruthy();
    expect(
      readFromModule({
        t: 'finish',
        scores: [{ seat: 2, delta: 700, note: '7 / 10' }],
        summary: '7 з 10',
      }),
    ).toBeTruthy();
  });

  it('drops anything the game does not expect', () => {
    expect(readFromModule({ t: 'fetch', url: 'https://example.com' })).toBeNull();
    expect(readFromModule({ t: 'timer', action: 'start', name: '../../x' })).toBeNull();
    expect(readFromModule('ready')).toBeNull();
  });

  it("plays one of the pack's audio files by its name, never by a path", () => {
    expect(
      readFromModule({ t: 'media', action: 'play', file: 'Мелодія 1.mp3', loop: true }),
    ).toBeTruthy();
    expect(readFromModule({ t: 'media', action: 'play', file: '../Images/a.png' })).toBeNull();
  });

  it('drops a view or an input heavier than its cap', () => {
    const heavy = 'х'.repeat(MODULE_VIEW_MAX_BYTES);

    expect(readFromModule({ t: 'show', views: { all: { heavy } } })).toBeNull();
    expect(readFromModule({ t: 'input', data: 'x'.repeat(MODULE_INPUT_MAX_BYTES + 1) })).toBeNull();
  });

  it('keeps what a module says was played, and drops a list it cannot read, never the result', () => {
    const result = { t: 'finish', scores: [{ seat: 1, delta: 100 }], summary: '1 / 1' };
    const recap = [{ text: 'Пісня', answer: 'Океан Ельзи', sound: 'Мелодія 1.mp3' }];

    expect(readFromModule({ ...result, recap })).toEqual({ ...result, recap });
    expect(readFromModule({ ...result, recap: [{ text: 'x', sound: '../a.mp3' }] })).toMatchObject(
      result,
    );
  });

  it('turns away a result that is not whole points, or too long a list', () => {
    expect(
      readFromModule({ t: 'finish', scores: [{ seat: 1, delta: 0.5 }], summary: '' }),
    ).toBeNull();
    const many = Array.from({ length: 21 }, (_, seat) => ({ seat, delta: 1 }));
    expect(readFromModule({ t: 'finish', scores: many, summary: '' })).toBeNull();
  });
});

describe('checkFromModule', () => {
  it('says which call was refused, which field, and why — for the chat that wrote it', () => {
    const read = checkFromModule({ t: 'controls', controls: { answering: 2, host: 'verdict' } });

    expect(read).toEqual({
      ok: false,
      refusal: expect.stringMatching(/^game\.controls\(…\) was refused: controls\.host — /),
    });
  });

  it('says a view is too big, and by what limit', () => {
    const read = checkFromModule({
      t: 'show',
      views: { all: 'x'.repeat(MODULE_VIEW_MAX_BYTES) },
    });

    expect(read).toEqual({
      ok: false,
      refusal:
        'A view given to game.show(…) is over 32 KB and was refused. Keep it smaller: only what the screen needs.',
    });
  });

  it('hands back a message it takes', () => {
    expect(checkFromModule({ t: 'controls', controls: { host: ['next'] } })).toMatchObject({
      ok: true,
      message: { t: 'controls' },
    });
  });
});
