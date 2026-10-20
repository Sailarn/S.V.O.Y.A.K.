import { describe, expect, it } from 'vitest';
import { MODULE_INPUT_MAX_BYTES, MODULE_VIEW_MAX_BYTES, readFromModule } from './moduleBridge.ts';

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

  it('turns away a result that is not whole points, or too long a list', () => {
    expect(
      readFromModule({ t: 'finish', scores: [{ seat: 1, delta: 0.5 }], summary: '' }),
    ).toBeNull();
    const many = Array.from({ length: 21 }, (_, seat) => ({ seat, delta: 1 }));
    expect(readFromModule({ t: 'finish', scores: many, summary: '' })).toBeNull();
  });
});
