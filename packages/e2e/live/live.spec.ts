import { expect, test } from '@playwright/test';
import { HEALTH_PATH } from '@svoyak/protocol';
import { t } from '../support/i18n.ts';
import { signIn } from '../support/table.ts';

// The hosted app, looked at as a visitor would: the server answers, the app loads in English
// with a profile already set, and the join screen asks the server about a PIN. No game is
// opened here.

test('the server answers its health check', async ({ request }) => {
  const response = await request.get(HEALTH_PATH);

  expect(response.ok()).toBe(true);
  expect(await response.json()).toMatchObject({ ok: true });
});

test('the app opens on its menu, and the join screen looks a PIN up', async ({ context, page }) => {
  await signIn(context, 'Live check');
  await page.goto('/');
  await expect(page.getByRole('button', { name: t('menu.newGame') })).toBeVisible();
  await page.getByRole('button', { name: t('menu.joinByPin') }).click();

  await page.getByLabel(t('join.pin')).fill('000000');
  await page.getByRole('button', { name: t('join.find') }).click();

  await expect(page.getByText(t('join.noSuchPin'))).toBeVisible();
});
