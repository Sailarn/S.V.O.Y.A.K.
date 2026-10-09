import { describe, expect, it } from 'vitest';
import { attributeValue } from './edit.ts';
import {
  newPack,
  newQuestion,
  newRound,
  newTheme,
  nextPrice,
  withRoundPrices,
  withThemePrices,
} from './factories.ts';
import { outlineOf } from './outline.ts';
import { insertItem, itemAt } from './structure.ts';
import { rootOf, serializeXml } from './xmlTree.ts';

const NAMES = {
  pack: 'Новий пак',
  round: (number: number) => `Раунд ${number}`,
  final: 'Фінал',
  author: 'Оксана',
  language: 'uk-UA',
  date: '09.10.2026',
  id: '00000000-0000-0000-0000-000000000001',
};

describe('newPack', () => {
  it('is SIGame’s standard shape: three rounds of six themes of five, and a final of seven', () => {
    const outline = outlineOf(newPack(NAMES));

    expect(outline.rounds.map((round) => [round.name, round.final, round.themes.length])).toEqual([
      ['Раунд 1', false, 6],
      ['Раунд 2', false, 6],
      ['Раунд 3', false, 6],
      ['Фінал', true, 7],
    ]);
    expect(
      outline.rounds.map((round) => round.themes[0]?.questions.map((question) => question.price)),
    ).toEqual([
      [100, 200, 300, 400, 500],
      [200, 400, 600, 800, 1000],
      [300, 600, 900, 1200, 1500],
      [0],
    ]);
    expect([outline.name, outline.total, outline.filled]).toEqual(['Новий пак', 97, 0]);
  });

  it('carries its author, language, date and id, as format 5', () => {
    const root = rootOf(newPack(NAMES));

    expect(['version', 'id', 'date', 'language'].map((name) => attributeValue(root, name))).toEqual(
      ['5', NAMES.id, NAMES.date, 'uk-UA'],
    );
    expect(serializeXml(newPack(NAMES))).toContain('<author>Оксана</author>');
  });

  it('escapes what a name holds', () => {
    const xml = serializeXml(newPack({ ...NAMES, pack: 'Tom & "Jerry"', author: '<b>' }));

    expect(xml).toContain('name="Tom &amp; &quot;Jerry&quot;"');
    expect(xml).toContain('<author>&lt;b&gt;</author>');
  });
});

describe('new items', () => {
  it('makes an empty question at a price, as SIQuester does', () => {
    const question = newQuestion(300);

    expect(serializeXml({ nodes: [question] })).toBe(
      '<question price="300"><params><param name="question" type="content"><item /></param></params><right><answer /></right></question>',
    );
  });

  it('makes a theme with its questions, and a round of its kind', () => {
    const document = insertItem(newPack(NAMES), [], 0, newRound('Extra', true));
    const withTheme = insertItem(document, [0], 0, newTheme('Fresh', [10, 20]));

    const outline = outlineOf(withTheme);

    expect(outline.rounds[0]).toEqual({
      name: 'Extra',
      final: true,
      themes: [
        {
          name: 'Fresh',
          sequential: false,
          questions: [
            { price: 10, preview: '', filled: false },
            { price: 20, preview: '', filled: false },
          ],
        },
      ],
    });
  });
});

describe('nextPrice', () => {
  it('follows the step between the first two prices', () => {
    expect(nextPrice([100, 200, 300], false)).toBe(400);
  });

  it('doubles a lone price', () => {
    expect(nextPrice([150], false)).toBe(300);
  });

  it('starts at 100, or 0 in a final', () => {
    expect([nextPrice([], false), nextPrice([], true)]).toEqual([100, 0]);
  });
});

describe('prices for a theme or a round', () => {
  it('sets a theme’s questions to base, base + step, …', () => {
    const document = newPack(NAMES);
    const theme = itemAt(document, [0, 0]);
    if (!theme) throw new Error('no theme');

    const priced = withThemePrices(theme, 50, 25);

    expect(
      outlineOf(insertItem(document, [0], 0, priced)).rounds[0]?.themes[0]?.questions.map(
        (question) => question.price,
      ),
    ).toEqual([50, 75, 100, 125, 150]);
  });

  it('sets every theme of a round the same way', () => {
    const document = newPack(NAMES);
    const round = itemAt(document, [1]);
    if (!round) throw new Error('no round');

    const priced = withRoundPrices(round, 10, 10);

    const themes = outlineOf(insertItem(document, [], 0, priced)).rounds[0]?.themes ?? [];
    expect(
      themes.every(
        (theme) => theme.questions.map((question) => question.price).join() === '10,20,30,40,50',
      ),
    ).toBe(true);
  });
});
