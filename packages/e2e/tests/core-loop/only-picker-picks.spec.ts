// spec: packages/e2e/specs/core-loop.md TC-02
import { t } from '../../support/i18n.ts';
import { cell, seat, seatTable } from '../../support/table.ts';
import { expect, test } from '../../support/test.ts';

const CONTENT_NOTE = 'Text, picture, sound, video and steps.';

test.describe('the core game loop', () => {
  test('only the picker or the host can open a cell', async ({ browser }) => {
    const table = await seatTable(browser);
    const everyone = [
      table.desktopHost,
      table.desktopPlayer,
      table.phonePlayer,
      table.desktopWatcher,
    ];

    // 1-2. PhonePlayer and DesktopWatcher each try a cell of their own. A refusal shows
    // nothing, so it is proved by what follows: had either cell opened, its announcement
    // would hide the board from the host's click, or announce 200 or 300 instead of 100.
    await cell(table.phonePlayer.page, 'Content', 200).click();
    await cell(table.desktopWatcher.page, 'Content', 300).click();

    // 3. DesktopHost clicks the cell Content 100 on DesktopPlayer's behalf.
    await cell(table.desktopHost.page, 'Content', 100).click();
    for (const { page } of everyone) {
      await expect(page.getByText(CONTENT_NOTE)).toBeVisible();
      await expect(page.getByText('100', { exact: true })).toBeVisible();
    }
    await expect(
      seat(table.desktopHost.page, 'DesktopPlayer').getByRole('button', {
        name: t('seat.picking'),
      }),
    ).toBeVisible();
  });
});
