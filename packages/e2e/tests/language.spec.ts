import uk from '../../client/src/i18n/locales/uk.json' with { type: 'json' };
import { t } from '../support/i18n.ts';
import { expect, test } from '../support/test.ts';

const PROFILE = JSON.stringify({ name: 'Guest', pic: null, lang: 'en' });

test('choosing a language changes the words at once, and the page opens in it again', async ({
  page,
}) => {
  await page.goto('/settings');
  // Set once, not before every load as the table's people have it: the choice has to last.
  await page.evaluate((profile) => localStorage.setItem('svoyak.account', profile), PROFILE);
  await page.reload();

  await page.getByRole('combobox', { name: t('bar.language') }).selectOption('uk');
  const inUkrainian = page.getByRole('combobox', { name: uk.bar.language });
  await expect(inUkrainian).toBeVisible();
  await page.reload();

  await expect(inUkrainian).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
});
