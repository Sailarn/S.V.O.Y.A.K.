import { t } from '../support/i18n.ts';
import { seat, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

test('a player renames themselves from the game, and the host accepts the new name', async ({
  browser,
}) => {
  const { host, petro } = await seatTable(browser);

  await petro.page.getByRole('button', { name: t('bar.profile', { name: 'Петро' }) }).click();
  const card = petro.page.getByRole('dialog');
  await card.getByLabel(t('profile.name')).fill('Котик');
  await card.getByRole('button', { name: t('profile.save') }).click();

  const onHost = seat(host.page, 'Котик');
  await expect(onHost.getByText('Петро', { exact: true })).toBeVisible();
  await onHost.getByRole('button', { name: t('seat.acceptName', { name: 'Котик' }) }).click();

  await expect(onHost.getByText('Петро', { exact: true })).toHaveCount(0);
  await expect(petro.page.getByRole('dialog')).toHaveCount(0);
});
