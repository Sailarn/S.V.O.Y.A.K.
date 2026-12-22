import { describe, expect, it } from 'vitest';
import { viewPrint } from './viewPrint.ts';

describe('viewPrint', () => {
  it('is the same for one view whatever order its keys were built in', () => {
    const one = viewPrint({ a: 1, b: { c: [1, 2], d: 'x' } });

    const other = viewPrint({ b: { d: 'x', c: [1, 2] }, a: 1 });

    expect(other).toBe(one);
  });

  it('differs when anything in the view differs', () => {
    const one = viewPrint({ seats: [{ score: 100 }] });

    const other = viewPrint({ seats: [{ score: 200 }] });

    expect(other).not.toBe(one);
  });

  it('leaves out the feed and keys set to nothing', () => {
    const one = viewPrint({ phase: 'game' });

    const other = viewPrint({ phase: 'game', feed: [{ line: 1 }], gone: undefined });

    expect(other).toBe(one);
  });
});
