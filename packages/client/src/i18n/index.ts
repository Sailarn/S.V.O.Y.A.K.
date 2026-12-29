import i18next, { type ResourceLanguage } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { LANGUAGES, type Language } from '@/i18n/languages';
import { reloadOnce } from '@/lib/reloadOnce';

/** Each language's words, a file of its own: only the one in use is waited for. */
const WORDS: Record<Language, () => Promise<{ default: ResourceLanguage }>> = {
  uk: () => import('@/i18n/locales/uk.json'),
  ru: () => import('@/i18n/locales/ru.json'),
  en: () => import('@/i18n/locales/en.json'),
};
const NAMESPACE = 'translation';

/** Loads a language's words, unless they are here already. */
async function loadWords(language: Language): Promise<void> {
  if (i18next.hasResourceBundle(language, NAMESPACE)) return;
  const words = await WORDS[language]();
  i18next.addResourceBundle(language, NAMESPACE, words.default);
}

/** Puts the app in another language, once its words are here; throws when they will not load. */
export async function setLanguage(language: Language): Promise<void> {
  await loadWords(language);
  await i18next.changeLanguage(language);
  document.documentElement.lang = language;
}

/** Whether the app now speaks `language`: false when its words would not load. */
async function speaks(language: Language): Promise<boolean> {
  try {
    await setLanguage(language);
    return true;
  } catch {
    return false;
  }
}

/** Starts the app in `language`, waiting only for its words. Where they will not load the page
 *  is reloaded once, for it may be from before a deploy; and then any other language will do:
 *  a page in another language beats a blank one. */
export async function initI18n(language: Language): Promise<void> {
  await i18next.use(initReactI18next).init({
    fallbackLng: false,
    supportedLngs: [...LANGUAGES],
    defaultNS: NAMESPACE,
    resources: {},
    interpolation: { escapeValue: false },
  });
  if (await speaks(language)) return;
  if (reloadOnce()) return new Promise<never>(() => undefined);
  for (const other of LANGUAGES) if (await speaks(other)) return;
  throw new Error('No language would load');
}

/** Loads the languages not in use once the app is up, so that choosing one is instant, and
 *  works with the network away or after a deploy has replaced this build's files. */
export function preloadLanguages(): void {
  for (const language of LANGUAGES) void loadWords(language).catch(() => undefined);
}
