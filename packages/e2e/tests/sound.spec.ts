import { t } from '../support/i18n.ts';
import { seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

test('a screen whose sound is off says so, and one click turns it on', async ({ browser }) => {
  const { desktopWatcher } = await seatTable(browser);
  const soundOff = desktopWatcher.page.getByRole('button', { name: t('board.soundOff') });
  // The click that joined was the tap that switched its sound on.
  await expect(soundOff).toHaveCount(0);

  // Reopened with nobody touching it — as a watcher's screen left on in incognito after a reload.
  await desktopWatcher.page.reload();
  await expect(soundOff).toBeVisible();
  await soundOff.click();

  await expect(soundOff).toHaveCount(0);
});
