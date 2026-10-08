import type { NewPackDetails } from '@svoyak/siq/document';

/** The app's languages as SIGame's packs name them. */
const SIQ_LANGUAGES: Record<string, string> = { uk: 'uk-UA', ru: 'ru-RU', en: 'en-US' };

export function siqLanguage(language: string): string {
  return SIQ_LANGUAGES[language] ?? language;
}

/** A day as SIGame writes it in a pack: `dd.mm.yyyy`. */
export function siqDate(day: Date): string {
  const twoDigits = (value: number) => String(value).padStart(2, '0');
  return `${twoDigits(day.getDate())}.${twoDigits(day.getMonth() + 1)}.${day.getFullYear()}`;
}

/** What a new pack is called and carries: its words in the app's language, its author the
 *  person's profile name. */
export function newPackDetails({
  translate,
  author,
  language,
  now,
  id,
}: {
  translate: (key: string, values?: { number?: number }) => string;
  author: string;
  language: string;
  now: Date;
  id: string;
}): NewPackDetails {
  return {
    pack: translate('editor.newPack.name'),
    round: (number) => translate('editor.newPack.round', { number }),
    final: translate('editor.newPack.final'),
    author,
    language: siqLanguage(language),
    date: siqDate(now),
    id,
  };
}
