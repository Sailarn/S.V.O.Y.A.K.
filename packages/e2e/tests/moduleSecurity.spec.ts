import { fileURLToPath } from 'node:url';
import { t } from '../support/i18n.ts';
import { person } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

const HOSTILE = fileURLToPath(new URL('../fixtures/hostile-module', import.meta.url));
const ATTACKS = [
  'fetch',
  'xhr',
  'ws',
  'beacon',
  'img',
  'rtc',
  'storage',
  'cookie',
  'parent',
  'popup',
  'top',
];

test('a hostile module gets out of its frame by no way it tries, as docs/03-modules.md §10 lists them', async ({
  browser,
}) => {
  const { page } = await person(browser, 'Author', 'desktop');
  // The stranger's server answers everything: a request that really leaves the frame gets
  // through and is counted, so a block can't hide behind a name that doesn't resolve.
  const escaped: string[] = [];
  await page.context().route(/evil\.example/, (route) => {
    escaped.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'text/plain', body: 'ok' });
  });
  await page.goto('/editor/module-test');

  await page.getByLabel(t('moduleTest.folder')).setInputFiles(HOSTILE);
  await page.getByRole('button', { name: t('moduleTest.run') }).click();

  const summary = ATTACKS.map((attack) => `${attack}:b`).join(',');
  await expect(page.getByText(t('moduleTest.result', { summary, scores: '' }))).toBeVisible({
    timeout: 20_000,
  });
  // Not one request reached the network, whatever the module believed.
  expect(escaped).toEqual([]);
  // The game's own page is where it was.
  await expect(page).toHaveURL(/\/editor\/module-test$/);
});
