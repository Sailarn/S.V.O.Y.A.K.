import { describe, expect, it } from 'vitest';
import { detectLanguage, LANGUAGES } from '@/i18n/languages';
import en from '@/i18n/locales/en.json';
import ru from '@/i18n/locales/ru.json';
import uk from '@/i18n/locales/uk.json';

const resources = { uk, ru, en };

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'string' ? `${prefix}${key}` : flatten(value, `${prefix}${key}.`),
  );
}

const PLACEHOLDER = /{{\s*(\w+)\s*}}/g;

function valueAt(tree: Tree, path: string): string {
  let node: string | Tree = tree;
  for (const key of path.split('.')) {
    if (typeof node === 'string') break;
    node = node[key] ?? '';
  }
  return typeof node === 'string' ? node : '';
}

function placeholdersOf(tree: Tree, path: string): string[] {
  return [...valueAt(tree, path).matchAll(PLACEHOLDER)].map((match) => match[1] ?? '').sort();
}

describe('translations', () => {
  const reference = flatten(resources.uk as Tree).sort();

  it.each(LANGUAGES)('%s has exactly the same keys as Ukrainian', (language) => {
    expect(flatten(resources[language] as Tree).sort()).toEqual(reference);
  });

  it.each(LANGUAGES)('%s uses the same placeholders in every string', (language) => {
    for (const key of reference) {
      expect(placeholdersOf(resources[language] as Tree, key), key).toEqual(
        placeholdersOf(resources.uk as Tree, key),
      );
    }
  });

  // A name that starts with the label on screen (WCAG 2.5.3): a voice user says what they see.
  it.each(LANGUAGES)(
    '%s names the buzzer before the signal by its visible label first',
    (language) => {
      const tree = resources[language] as Tree;

      expect(valueAt(tree, 'board.buzz.early').startsWith(valueAt(tree, 'board.buzz.armed'))).toBe(
        true,
      );
    },
  );
});

describe('detectLanguage', () => {
  it('takes the first language we speak', () => {
    expect(detectLanguage(['de-DE', 'ru-RU', 'en'])).toBe('ru');
    expect(detectLanguage(['uk'])).toBe('uk');
  });

  it('falls back to English for everyone else', () => {
    expect(detectLanguage(['de', 'pl'])).toBe('en');
    expect(detectLanguage([])).toBe('en');
  });
});
