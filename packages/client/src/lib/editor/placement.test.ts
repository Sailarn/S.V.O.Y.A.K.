import { parseXml } from '@svoyak/siq/document';
import { describe, expect, it } from 'vitest';
import { pasteTarget } from '@/lib/editor/placement';

const PACK = parseXml(
  '<package name="P" version="5"><rounds><round name="R1"><themes><theme name="T1"><questions><question price="100" /><question price="200" /></questions></theme></themes></round><round name="R2" /></rounds></package>',
);

describe('pasteTarget', () => {
  it('puts a piece after the selected item of its own level', () => {
    expect(pasteTarget(PACK, 3, [0, 0, 0])).toEqual({ parent: [0, 0], index: 1 });
    expect(pasteTarget(PACK, 2, [0, 0, 1])).toEqual({ parent: [0], index: 1 });
  });

  it('puts a piece at the end of the selected parent', () => {
    expect(pasteTarget(PACK, 3, [0, 0])).toEqual({ parent: [0, 0], index: 2 });
    expect(pasteTarget(PACK, 2, [1])).toEqual({ parent: [1], index: 0 });
  });

  it('puts a round at the end when nothing is selected', () => {
    expect(pasteTarget(PACK, 1, null)).toEqual({ parent: [], index: 2 });
  });

  it('has no place for a question without a theme selected', () => {
    expect(pasteTarget(PACK, 3, [0])).toBeNull();
    expect(pasteTarget(PACK, 3, null)).toBeNull();
  });
});
