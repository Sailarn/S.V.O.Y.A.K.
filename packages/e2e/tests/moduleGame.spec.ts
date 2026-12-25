import { t } from '../support/i18n.ts';
import { CLOSEST_NUMBER, modulePack } from '../support/modulePack.ts';
import { changeLine } from '../support/scoreLines.ts';
import { cell, expectScore, next, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

const REF = CLOSEST_NUMBER.ref;

test('a module cell plays in a real game: named on its card, its stage on every screen, the points the host accepts', {
  tag: '@smoke',
}, async ({ browser }) => {
  const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = await seatTable(
    browser,
    modulePack(CLOSEST_NUMBER),
  );

  await cell(desktopPlayer.page, 'Numbers', 100).click();
  await expect(desktopWatcher.page.getByText('Closest number')).toBeVisible();
  await next(desktopHost);

  // The stage is the module's, on the watcher's screen as on every screen; the answer field is the game's.
  const stage = desktopWatcher.page.frameLocator(`iframe[title="${REF}"]`);
  await expect(stage.getByText('The height of Hoverla, m?')).toBeVisible();
  await desktopPlayer.page.getByLabel(t('board.write.label'), { exact: true }).fill('2000');
  await desktopPlayer.page.getByRole('button', { name: t('board.write.send') }).click();
  await phonePlayer.page.getByLabel(t('board.write.label'), { exact: true }).fill('1500');
  await phonePlayer.page.getByRole('button', { name: t('board.write.send') }).click();

  // Both guessed: the module finishes and proposes; the points move once the host accepts.
  await expect(stage.getByText('2061')).toBeVisible();
  await expect(desktopHost.page.getByText(t('module.proposal'))).toBeVisible();
  await expectScore(desktopWatcher.page, 'DesktopPlayer', 0);
  await desktopHost.page.getByRole('button', { name: t('module.accept') }).click();

  await expectScore(desktopWatcher.page, 'DesktopPlayer', 100);
  await expectScore(desktopWatcher.page, 'PhonePlayer', 0);
  await next(desktopHost);
  await expect(cell(desktopWatcher.page, 'Numbers', 100)).toHaveCount(0);
});

/** Makes the page slow to do what React leaves for just after drawing, as a busy machine is: a
 *  module's frame is then up and talking before that work is done. */
function slowAfterDrawing(): void {
  const post = MessagePort.prototype.postMessage;
  MessagePort.prototype.postMessage = function (this: MessagePort, message: unknown) {
    const send = () => post.call(this, message);
    if (document.querySelector('iframe')) setTimeout(send, 500);
    else send();
  };
}

test('@phone a module starts on a busy machine too, its first word heard', async ({ browser }) => {
  const { desktopHost, desktopPlayer, desktopWatcher } = await seatTable(
    browser,
    modulePack(CLOSEST_NUMBER),
  );
  await cell(desktopPlayer.page, 'Numbers', 100).click();
  await desktopHost.page.evaluate(slowAfterDrawing);

  await next(desktopHost);

  const stage = desktopWatcher.page.frameLocator(`iframe[title="${REF}"]`);
  await expect(stage.getByText('The height of Hoverla, m?')).toBeVisible();
});

test('@phone a module’s points are lines of their own, which the host changes like a verdict', async ({
  browser,
}) => {
  const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = await seatTable(
    browser,
    modulePack(CLOSEST_NUMBER),
  );
  await cell(desktopPlayer.page, 'Numbers', 100).click();
  await next(desktopHost);
  await desktopPlayer.page.getByLabel(t('board.write.label'), { exact: true }).fill('2000');
  await desktopPlayer.page.getByRole('button', { name: t('board.write.send') }).click();
  await phonePlayer.page.getByLabel(t('board.write.label'), { exact: true }).fill('1500');
  await phonePlayer.page.getByRole('button', { name: t('board.write.send') }).click();
  await desktopHost.page.getByRole('button', { name: t('module.accept') }).click();
  await expectScore(desktopWatcher.page, 'DesktopPlayer', 100);

  await desktopHost.page.getByRole('button', { name: t('chat.title') }).click();
  const line = t('feed.moduleScore', { subject: 'DesktopPlayer', change: '+100' });
  await expect(desktopHost.page.getByText(line)).toBeVisible();
  await desktopHost.page
    .getByRole('button', { name: t('feed.info.open') })
    .last()
    .click();
  const card = desktopHost.page.getByRole('dialog');
  await card.getByLabel(t('feed.info.changePoints')).fill('50');
  await card.getByRole('button', { name: t('feed.info.apply') }).click();
  await expectScore(desktopWatcher.page, 'DesktopPlayer', 50);

  // Marked wrong, it costs the question's price until the host types another number.
  await changeLine(desktopHost.page, 'reject');
  await expectScore(desktopWatcher.page, 'DesktopPlayer', -100);
  await changeLine(desktopHost.page, 'accept', 50);
  await expectScore(desktopWatcher.page, 'DesktopPlayer', 50);

  // PhonePlayer has no line under the question, so the host may still give them points for it.
  await desktopHost.page.getByRole('button', { name: t('feed.award.open') }).click();
  await expect(card.getByRole('button', { name: 'DesktopPlayer', exact: true })).toHaveCount(0);
  await card.getByRole('button', { name: 'PhonePlayer', exact: true }).click();
  await card.getByRole('button', { name: t('feed.award.apply') }).click();
  await expectScore(desktopWatcher.page, 'PhonePlayer', 100);
  await expect(desktopHost.page.getByRole('button', { name: t('feed.award.open') })).toHaveCount(0);

  await desktopWatcher.page.getByRole('button', { name: t('chat.title') }).click();
  await expect(
    desktopWatcher.page.getByText(
      t('feed.moduleScore', { subject: 'DesktopPlayer', change: '+50' }),
    ),
  ).toBeVisible();
});
