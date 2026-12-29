import type { Plugin } from 'vite';

/** What the app chooses a language by, handed in by the build's own config: this file runs
 *  there, before the app's imports mean anything. */
export interface LanguageChoice {
  languages: readonly string[];
  fallback: string;
  /** Where the browser keeps the profile, its language with it. */
  accountKey: string;
}

/** The script in the page's head that starts loading the words of the language this browser
 *  uses, beside the app rather than after it. It guesses as the app itself will choose
 *  (`state/account.ts`); a wrong guess costs a file nobody needed yet, and nothing else. */
export function languageScript(files: Record<string, string>, choice: LanguageChoice): string {
  return `(() => {
  const files = ${JSON.stringify(files)};
  let language;
  try { language = JSON.parse(localStorage.getItem(${JSON.stringify(choice.accountKey)})).lang; } catch {}
  const spoken = [language, ...navigator.languages.map((tag) => tag.toLowerCase().split('-')[0])];
  const link = document.createElement('link');
  link.rel = 'modulepreload';
  link.href = files[spoken.find((each) => Object.hasOwn(files, each)) ?? ${JSON.stringify(choice.fallback)}];
  document.head.append(link);
})();`;
}

/** Puts that script into the built page, with the languages' files as the build named them. */
export function languagePreload(choice: LanguageChoice): Plugin {
  return {
    name: 'svoyak-language-preload',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (_page, { bundle }) => {
        const chunks = Object.values(bundle ?? {});
        const fileOf = (language: string) => {
          const chunk = chunks.find(
            (each) => each.type === 'chunk' && each.facadeModuleId?.endsWith(`/${language}.json`),
          );
          if (!chunk) throw new Error(`No file of its own for the words of «${language}»`);
          return `/${chunk.fileName}`;
        };
        const files = Object.fromEntries(
          choice.languages.map((language) => [language, fileOf(language)]),
        );
        return [
          { tag: 'script', children: languageScript(files, choice), injectTo: 'head-prepend' },
        ];
      },
    },
  };
}
