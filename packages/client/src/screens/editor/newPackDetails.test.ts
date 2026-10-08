import { describe, expect, it } from 'vitest';
import { newPackDetails, siqDate, siqLanguage } from '@/screens/editor/newPackDetails';

describe('siqDate', () => {
  it('writes a day the way SIGame does, dd.mm.yyyy', () => {
    expect(siqDate(new Date(2026, 0, 5))).toBe('05.01.2026');
  });
});

describe('siqLanguage', () => {
  it('names the app’s language as SIGame’s packs do', () => {
    expect(['uk', 'ru', 'en'].map(siqLanguage)).toEqual(['uk-UA', 'ru-RU', 'en-US']);
  });

  it('keeps a language it doesn’t know as it is', () => {
    expect(siqLanguage('de')).toBe('de');
  });
});

describe('newPackDetails', () => {
  it('takes the words from the app and the author from the profile', () => {
    const words: Record<string, string> = {
      'editor.newPack.name': 'Новий пак',
      'editor.newPack.final': 'Фінал',
    };
    const translate = (key: string, values?: { number?: number }) =>
      key === 'editor.newPack.round' ? `Раунд ${values?.number}` : (words[key] ?? key);

    const details = newPackDetails({
      translate,
      author: 'Оксана',
      language: 'uk',
      now: new Date(2026, 9, 9),
      id: 'pack-id',
    });

    expect({ ...details, round: details.round(2) }).toEqual({
      pack: 'Новий пак',
      round: 'Раунд 2',
      final: 'Фінал',
      author: 'Оксана',
      language: 'uk-UA',
      date: '09.10.2026',
      id: 'pack-id',
    });
  });
});
