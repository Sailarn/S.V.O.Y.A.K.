import { describe, expect, it } from 'vitest';
import { nameThisBrowser } from '@/lib/diagnostics/browserCookie';

/** A cookie jar that behaves like `document.cookie`: writing sets one cookie, reading gives
 *  them all. */
function jar(initial = '') {
  const cookies = new Map(
    initial
      .split('; ')
      .filter(Boolean)
      .map((pair) => pair.split('=') as [string, string]),
  );
  const written: string[] = [];
  return {
    written,
    get cookie() {
      return [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    },
    set cookie(line: string) {
      written.push(line);
      const [pair = ''] = line.split(';');
      const [name = '', value = ''] = pair.split('=');
      cookies.set(name, value);
    },
  };
}

describe('nameThisBrowser', () => {
  it('gives a browser without a name one, for the whole site', () => {
    const cookies = jar('other=1');

    nameThisBrowser(cookies);

    expect(cookies.cookie).toMatch(/svoyak-browser=[a-z0-9]{8}/);
    expect(cookies.written[0]).toContain('path=/');
  });

  it('keeps the name a browser already has', () => {
    const cookies = jar('svoyak-browser=abcd1234');

    nameThisBrowser(cookies);

    expect(cookies.written).toEqual([]);
  });

  it('does nothing when the browser refuses cookies', () => {
    const refusing = {
      get cookie(): string {
        throw new Error('denied');
      },
    };

    expect(() => nameThisBrowser(refusing)).not.toThrow();
  });
});
