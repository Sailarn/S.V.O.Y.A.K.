import { t } from '../support/i18n.ts';
import { seat, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

test('a player renames themselves from the game, and the host accepts the new name', async ({
  browser,
}) => {
  const { desktopHost, phonePlayer } = await seatTable(browser);

  await phonePlayer.page
    .getByRole('button', { name: t('bar.profile', { name: 'PhonePlayer' }) })
    .click();
  const card = phonePlayer.page.getByRole('dialog');
  await card.getByLabel(t('profile.name')).fill('Kitty');
  await card.getByRole('button', { name: t('profile.save') }).click();

  const onHost = seat(desktopHost.page, 'Kitty');
  await expect(onHost.getByText('PhonePlayer', { exact: true })).toBeVisible();
  await onHost.getByRole('button', { name: t('seat.acceptName', { name: 'Kitty' }) }).click();

  await expect(onHost.getByText('PhonePlayer', { exact: true })).toHaveCount(0);
  await expect(phonePlayer.page.getByRole('dialog')).toHaveCount(0);
});
