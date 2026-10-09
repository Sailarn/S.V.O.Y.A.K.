import { describe, expect, it } from 'vitest';
import { languageOptions } from '@/screens/editor/packLanguage';

const WORDS = { none: '—', other: 'Інша' };

describe('languageOptions', () => {
  it('offers SIQuester’s languages, Ukrainian first, by their codes', () => {
    expect(languageOptions('uk-UA', WORDS).map((option) => option.value)).toEqual([
      '',
      'uk-UA',
      'ru-RU',
      'en-US',
      'sr-RS',
      'uz',
      'other',
    ]);
  });

  it('names each in its own language, and “other” in the app’s', () => {
    const labels = languageOptions('', WORDS).map((option) => option.label);

    expect(labels).toEqual(['—', 'Українська', 'Русский', 'English', 'Srpski', "O'zbek", 'Інша']);
  });

  it('keeps a code a pack already has that the list doesn’t, as written', () => {
    expect(languageOptions('de-DE', WORDS).at(-1)).toEqual({ value: 'de-DE', label: 'de-DE' });
  });
});
