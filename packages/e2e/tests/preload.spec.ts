import { t } from '../support/i18n.ts';
import { seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

test('every screen says in the chat when it has loaded the round’s media, as in SIGame', async ({
  browser,
}) => {
  const { host } = await seatTable(browser);

  await host.page.getByRole('button', { name: t('chat.title') }).click();

  for (const who of ['Оксана', 'Петро', 'Телевізор']) {
    await expect(host.page.getByText(t('feed.preloaded', { who, number: 1 }))).toBeVisible();
  }
});
