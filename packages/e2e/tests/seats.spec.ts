import { t } from '../support/i18n.ts';
import { seat, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

test('the host adds a seat and takes one away in a running game, as in SIGame', async ({
  browser,
}) => {
  const table = await seatTable(browser);
  const { page } = table.desktopHost;
  const openSeats = async () => {
    await page.getByRole('button', { name: t('tools.short') }).click();
    await page.getByRole('button', { name: new RegExp(t('tools.items.seats.title')) }).click();
  };
  const fifth = page.getByText(t('lobby.emptySeat', { seat: 5 }), { exact: true });

  await openSeats();
  await page.getByRole('button', { name: t('tools.seats.add') }).click();
  await page.keyboard.press('Escape');
  await expect(fifth).toBeVisible();

  await openSeats();
  await page.getByRole('button', { name: t('tools.seats.remove', { seat: 2 }) }).click();
  await page.getByRole('button', { name: t('tools.seats.removeGo'), exact: true }).click();
  await page.keyboard.press('Escape');

  await expect(seat(page, 'PhonePlayer')).toHaveCount(0);
  await expect(seat(page, 'DesktopPlayer')).toBeVisible();
  await expect(fifth).toHaveCount(0);
});
