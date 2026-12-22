import type { Page } from '@playwright/test';
import { t } from '../support/i18n.ts';
import { cell, openBuzzers, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

const QUESTION = 'Text only. What is 2 + 2?';

/** The clipboard, kept in the page where the test can read it back: neither browser lets a
 *  test read the real one. */
async function watchClipboard(page: Page): Promise<void> {
  await page.evaluate(() => {
    const kept: { text?: string } = {};
    Object.defineProperty(window, 'copiedForTest', { value: kept });
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          kept.text = text;
        },
      },
    });
  });
}

function copiedOn(page: Page): Promise<string | undefined> {
  return page.evaluate(
    () => (window as unknown as { copiedForTest: { text?: string } }).copiedForTest.text,
  );
}

test('@phone nothing on the game screen selects by accident; the question copies on a right-click or a long press', async ({
  browser,
}) => {
  const { desktopHost, desktopPlayer, phonePlayer } = await seatTable(browser);
  await cell(desktopPlayer.page, 'Content', 100).click();
  await openBuzzers(desktopHost, 'What is 2 + 2?');

  // Words on the stage do not select; what is typed in the chat still does.
  const words = desktopPlayer.page.getByText(QUESTION, { exact: true });
  await words.click({ clickCount: 3 });
  expect(await desktopPlayer.page.evaluate(() => String(window.getSelection()))).toBe('');
  await desktopPlayer.page.getByRole('button', { name: t('chat.title') }).click();
  const field = desktopPlayer.page.getByPlaceholder(t('chat.placeholder'));
  await field.fill('four');
  await field.selectText();
  expect(
    await field.evaluate((input: HTMLInputElement) =>
      input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0),
    ),
  ).toBe('four');

  await watchClipboard(desktopPlayer.page);
  await words.click({ button: 'right' });
  await desktopPlayer.page.getByRole('button', { name: t('board.copy') }).click();
  await expect(desktopPlayer.page.getByRole('button', { name: t('board.copied') })).toBeVisible();
  expect(await copiedOn(desktopPlayer.page)).toBe(QUESTION);

  // A finger held on the words, as a phone's long press.
  const phoneWords = phonePlayer.page.getByText(QUESTION, { exact: true });
  await watchClipboard(phonePlayer.page);
  const box = await phoneWords.boundingBox();
  const at = { clientX: (box?.x ?? 0) + 5, clientY: (box?.y ?? 0) + 5, pointerType: 'touch' };
  await phoneWords.dispatchEvent('pointerdown', at);
  await phonePlayer.page.waitForTimeout(700);
  await phoneWords.dispatchEvent('pointerup', at);
  await phonePlayer.page.getByRole('button', { name: t('board.copy') }).click();
  expect(await copiedOn(phonePlayer.page)).toBe(QUESTION);
});
