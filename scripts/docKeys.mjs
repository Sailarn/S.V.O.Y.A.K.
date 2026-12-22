// The app's own words quoted in the committed docs, checked against the locales: each
// «Text» (`some.key`) or "Text" (`some.key`) needs the key in uk, ru and en, and the English
// text to read as quoted (case aside; {{values}} match anything). Run by `pnpm check:ci`.
//   node scripts/docKeys.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const LOCALES = join(ROOT, 'packages/client/src/i18n/locales');
const LANGUAGES = ['uk', 'ru', 'en'];
const DOCS = ['README.md', 'GUIDE.md', 'handbook', 'packages/e2e/specs'];
const QUOTED_WITH_KEY = /(?:«([^»]+)»|"([^"\n]+)")\s*\(`([\w.]+)`\)/g;

function markdownIn(path) {
  const full = join(ROOT, path);
  if (path.endsWith('.md')) return [path];
  return readdirSync(full, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() || entry.name.endsWith('.md') ? markdownIn(join(path, entry.name)) : [],
  );
}

function lookUp(tree, key) {
  return key
    .split('.')
    .reduce((node, part) => (node && typeof node === 'object' ? node[part] : undefined), tree);
}

function readsAs(text, quoted) {
  const plain = text.replace(/<[^>]+>/g, '');
  const pattern = plain
    .split(/\{\{[^}]+\}\}/)
    .map((piece) => piece.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('.+');
  return new RegExp(`^${pattern}$`, 'i').test(quoted.trim());
}

const locales = Object.fromEntries(
  LANGUAGES.map((language) => [
    language,
    JSON.parse(readFileSync(join(LOCALES, `${language}.json`), 'utf8')),
  ]),
);
const problems = [];
let checked = 0;
for (const doc of DOCS.flatMap(markdownIn)) {
  const lines = readFileSync(join(ROOT, doc), 'utf8').split('\n');
  lines.forEach((line, index) => {
    for (const match of line.matchAll(QUOTED_WITH_KEY)) {
      const quoted = match[1] ?? match[2];
      const key = match[3];
      const where = `${doc}:${index + 1}`;
      checked += 1;
      const missing = LANGUAGES.filter(
        (language) => typeof lookUp(locales[language], key) !== 'string',
      );
      if (missing.length > 0)
        problems.push(`${where}: \`${key}\` missing in ${missing.join(', ')}`);
      else if (!readsAs(lookUp(locales.en, key), quoted))
        problems.push(`${where}: «${quoted}» but \`${key}\` reads «${lookUp(locales.en, key)}»`);
    }
  });
}
for (const problem of problems) process.stderr.write(`${problem}\n`);
process.stdout.write(`doc keys: ${checked} quoted texts checked, ${problems.length} wrong\n`);
if (problems.length > 0) process.exitCode = 1;
