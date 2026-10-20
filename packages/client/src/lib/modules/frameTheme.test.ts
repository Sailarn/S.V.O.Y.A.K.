import { describe, expect, it } from 'vitest';
import { frameTheme } from '@/lib/modules/frameTheme';

describe('frameTheme', () => {
  it("hands the module the page's own tokens under --sv-* names, and the kit", () => {
    const css = frameTheme((property) => (property === '--color-surface-2' ? ' #13161d ' : ''));

    expect(css).toContain(':root { --sv-surface-2: #13161d; }');
    expect(css).toContain('.sv-button');
  });

  it('leaves out a token the page does not have', () => {
    expect(frameTheme(() => '')).toContain(':root {  }');
  });
});
