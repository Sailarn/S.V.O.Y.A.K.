import en from '../../client/src/i18n/locales/en.json' with { type: 'json' };

type Strings = { [key: string]: string | Strings };

/** The app's own English for a key, its `{{params}}` filled - what a button or a line
 *  says, read from where the app reads it, so a change of wording never breaks a test. */
export function t(key: string, params: Record<string, string | number> = {}): string {
  let found: string | Strings = en as Strings;
  for (const part of key.split('.')) {
    found = typeof found === 'string' ? found : (found[part] ?? '');
  }
  if (typeof found !== 'string' || found === '') throw new Error(`No English for ${key}`);
  return found.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params[name] ?? ''));
}
