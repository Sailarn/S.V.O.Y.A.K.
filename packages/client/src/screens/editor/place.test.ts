import { outlineOf, parseXml } from '@svoyak/siq/document';
import { describe, expect, it } from 'vitest';
import { placeLabel } from '@/screens/editor/place';

const OUTLINE = outlineOf(
  parseXml(
    '<package name="P" version="5"><rounds><round name="Раунд 1"><themes><theme name=""><questions><question price="300" /></questions></theme></themes></round></rounds></package>',
  ),
);
const WORDS = { pack: 'Пак', files: 'Файли', untitled: '(без назви)' };

describe('placeLabel', () => {
  it('names a question by its round, theme and price', () => {
    expect(placeLabel(OUTLINE, [0, 0, 0], WORDS)).toBe('Раунд 1 · (без назви) · 300');
  });

  it('names the pack, and the files nothing points to', () => {
    expect([placeLabel(OUTLINE, [], WORDS), placeLabel(OUTLINE, null, WORDS)]).toEqual([
      'Пак',
      'Файли',
    ]);
  });
});
