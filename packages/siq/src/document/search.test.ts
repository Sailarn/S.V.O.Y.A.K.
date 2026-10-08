import { describe, expect, it } from 'vitest';
import { EVERYTHING_XML } from './fixtures/everything.ts';
import { searchPack } from './search.ts';
import { parseXml } from './xmlTree.ts';

const document = parseXml(EVERYTHING_XML);

describe('searchPack', () => {
  it('finds names, question texts and answers, in the tree’s order', () => {
    expect(searchPack(document, 'final')).toEqual([[1], [1, 0], [1, 0, 0]]);
  });

  it('ignores letter case and decodes what it reads', () => {
    expect(searchPack(document, 'QUOTES" & <BRACKETS')).toEqual([[0, 0, 0]]);
  });

  it('finds a question by its answer, its comment for the host, or a file it uses', () => {
    expect(searchPack(document, 'uno')).toEqual([[0, 0, 0]]);
    expect(searchPack(document, 'only the host')).toEqual([[0, 0, 0]]);
    expect(searchPack(document, 'sound.mp3')).toEqual([[0, 0, 0]]);
  });

  it('finds the pack itself by its name or comment', () => {
    expect(searchPack(document, 'for tests')).toEqual([[]]);
  });

  it('finds nothing for an empty search', () => {
    expect(searchPack(document, '  ')).toEqual([]);
  });
});
