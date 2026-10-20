import { describe, expect, it } from 'vitest';
import { statsPage } from './page.ts';
import { isStatsKey } from './route.ts';
import { snapshot } from './snapshot.ts';

describe('isStatsKey', () => {
  it('lets in only the key set for the server', () => {
    expect(isStatsKey('secret', 'secret')).toBe(true);
    expect(isStatsKey('guess', 'secret')).toBe(false);
  });

  it('lets nobody in while no key is set', () => {
    expect(isStatsKey('', undefined)).toBe(false);
    expect(isStatsKey('', '')).toBe(false);
  });

  it('lets nobody in without a key', () => {
    expect(isStatsKey(null, 'secret')).toBe(false);
  });
});

describe('statsPage', () => {
  it('shows an error’s text as text, never as markup', () => {
    const stats = snapshot();

    const page = statsPage(
      {
        ...stats,
        errors: { total: 1, latest: [{ at: 0, message: '<script>alert(1)</script>' }] },
      },
      'key',
    );

    expect(page).toContain('&lt;script&gt;');
    expect(page).not.toContain('<script>');
  });
});
