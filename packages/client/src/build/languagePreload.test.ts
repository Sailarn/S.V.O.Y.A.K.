import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { languageScript } from '@/build/languagePreload';

const FILES = { uk: '/assets/uk-1.js', en: '/assets/en-1.js' };
const CHOICE = { languages: ['uk', 'en'], fallback: 'en', accountKey: 'account' };

/** Runs the script as a browser would, and says which file it asks for. */
function askedFor(browser: { profile?: string | Error; languages: string[] }): unknown {
  const added: { rel?: string; href?: string }[] = [];
  runInNewContext(languageScript(FILES, CHOICE), {
    localStorage: {
      getItem: () => {
        if (browser.profile instanceof Error) throw browser.profile;
        return browser.profile ?? null;
      },
    },
    navigator: { languages: browser.languages },
    document: {
      createElement: () => ({}),
      head: { append: (link: object) => added.push(link) },
    },
  });
  return added;
}

const loads = (href: string) => [{ rel: 'modulepreload', href }];

describe('the language asked for ahead of the app', () => {
  it('is the profile’s own, whatever the browser speaks', () => {
    const profile = JSON.stringify({ name: 'Оксана', lang: 'uk' });

    expect(askedFor({ profile, languages: ['en-US'] })).toEqual(loads(FILES.uk));
  });

  it('is the first one we have of the browser’s, with no profile yet', () => {
    expect(askedFor({ languages: ['de-DE', 'uk-UA', 'en'] })).toEqual(loads(FILES.uk));
  });

  it('is the fallback for a browser that speaks none of ours', () => {
    expect(askedFor({ languages: ['pl'] })).toEqual(loads(FILES.en));
  });

  it('is still asked for where storage throws, or holds something else', () => {
    const denied = askedFor({ profile: new Error('denied'), languages: ['uk'] });
    const broken = askedFor({ profile: '{ not json', languages: ['uk'] });

    expect([denied, broken]).toEqual([loads(FILES.uk), loads(FILES.uk)]);
  });
});
