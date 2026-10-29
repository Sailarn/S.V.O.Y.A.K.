import { describe, expect, it } from 'vitest';
import { EVERYTHING_XML } from './fixtures/everything.ts';
import { outlineOf, packTitle } from './outline.ts';
import { parseXml } from './xmlTree.ts';

describe('outlineOf', () => {
  it('reads rounds, themes and questions in order', () => {
    const outline = outlineOf(parseXml(EVERYTHING_XML));

    expect(outline.rounds.map((round) => [round.name, round.final])).toEqual([
      ['Round one', false],
      ['Final', true],
    ]);
    expect(outline.rounds[0]?.themes[0]?.questions.map((question) => question.price)).toEqual([
      100, 200, 300,
    ]);
  });

  it('gives each question the first words of its question text', () => {
    const outline = outlineOf(parseXml(EVERYTHING_XML));

    expect(outline.rounds[0]?.themes[0]?.questions[0]?.preview).toBe(
      'Text with "quotes" & <brackets>',
    );
  });

  it('counts questions, and those with something to ask', () => {
    const xml =
      '<package name="P" version="5"><rounds><round name="R"><themes><theme name="T"><questions>' +
      '<question price="100"><params><param name="question" type="content"><item>Asked</item></param></params><right><answer>A</answer></right></question>' +
      '<question price="200"><params><param name="question" type="content"><item> </item></param></params><right><answer>A</answer></right></question>' +
      '<question price="300"><right><answer>A</answer></right></question>' +
      '</questions></theme></themes></round></rounds></package>';

    const outline = outlineOf(parseXml(xml));

    expect(outline.total).toBe(3);
    expect(outline.filled).toBe(1);
    expect(outline.rounds[0]?.themes[0]?.questions.map((question) => question.filled)).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('takes a module cell as filled, its module for its preview', () => {
    const xml =
      '<package name="P" version="5" xmlns:svoyak="https://github.com/Sailarn/S.V.O.Y.A.K."><rounds><round name="R"><themes><theme name="T"><questions>' +
      '<question price="100" svoyak:module="speed-round@0.1.0"><svoyak:content>{}</svoyak:content></question>' +
      '</questions></theme></themes></round></rounds></package>';

    const question = outlineOf(parseXml(xml)).rounds[0]?.themes[0]?.questions[0];

    expect(question).toEqual({ price: 100, preview: 'speed-round@0.1.0', filled: true });
  });

  it('reads a pack with no rounds', () => {
    const outline = outlineOf(parseXml('<package name="Empty" version="5" />'));

    expect(outline).toEqual({ name: 'Empty', rounds: [], total: 0, filled: 0 });
  });
});

describe('packTitle', () => {
  it('is the pack’s name, decoded', () => {
    expect(packTitle(parseXml(EVERYTHING_XML))).toBe('Everything & more');
  });
});
