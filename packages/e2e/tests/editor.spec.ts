import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { TEST_PACK } from '../support/globalSetup.ts';
import { t } from '../support/i18n.ts';
import { person } from '../support/table.ts';

/** Chrome's file pickers can't be driven by a test, so the page gets a stand-in: one file
 *  "on disk" holding the test pack, which every pick returns and every save writes into.
 *  Everything else — the working copy in private storage, locks, the store, the screen —
 *  is the browser's own. */
async function withPackOnDisk(page: Page): Promise<void> {
  await page.addInitScript((packBase64: string) => {
    const bytes = Uint8Array.from(atob(packBase64), (character) => character.charCodeAt(0));
    const written: Blob[] = [];
    const handle = {
      kind: 'file',
      name: 'svoyak-test.siq',
      isSameEntry: async (other: unknown) => other === handle,
      getFile: async () => new File([written.at(-1) ?? bytes], 'svoyak-test.siq'),
      createWritable: async () => ({
        write: async (data: Blob) => {
          written.push(data);
        },
        close: async () => undefined,
      }),
      queryPermission: async () => 'granted',
    };
    Object.assign(window, {
      showOpenFilePicker: async () => [handle],
      showSaveFilePicker: async () => handle,
      writtenPacks: written,
    });
  }, readFileSync(TEST_PACK).toString('base64'));
}

async function packsWritten(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { writtenPacks: Blob[] }).writtenPacks.length);
}

/** Whether the editor has kept a draft in private storage yet. */
async function draftKept(page: Page): Promise<boolean> {
  return page.evaluate(async () => {
    try {
      const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle('editor');
      const index = await (await (await folder.getFileHandle('index.json')).getFile()).text();
      return (JSON.parse(index) as { draftSavedAt: number | null }[]).some(
        (copy) => copy.draftSavedAt !== null,
      );
    } catch {
      return false;
    }
  });
}

async function openEditorWithPack(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await expect(page.getByText(t('editor.empty.title'))).toBeVisible();
  await page
    .getByRole('button', { name: t('editor.open') })
    .first()
    .click();
  await expect(page.getByLabel(t('editor.tree.packName'))).toBeVisible();
}

test.describe('the pack editor', () => {
  test('opens a pack, renames it, undoes and redoes, and saves it back', async ({ browser }) => {
    const author = await person(browser, 'Автор', 'desktop');
    const { page } = author;
    await withPackOnDisk(page);
    const unsaved = page.getByRole('img', { name: t('editor.unsavedMark') });
    const name = page.getByLabel(t('editor.tree.packName'));

    await openEditorWithPack(page);
    const original = await name.inputValue();
    await expect(page.getByText('Основи', { exact: false }).first()).toBeVisible();
    await name.fill('Перейменований пак');
    await name.press('Enter');

    await expect(page.getByRole('tab', { name: /Перейменований пак/ })).toBeVisible();
    await expect(unsaved).toBeVisible();

    await page.keyboard.press('Control+z');
    await expect(name).toHaveValue(original);
    await expect(unsaved).toHaveCount(0);
    await page.keyboard.press('Control+Shift+z');
    await expect(name).toHaveValue('Перейменований пак');

    await page.getByRole('button', { name: t('editor.save'), exact: true }).click();
    await expect(unsaved).toHaveCount(0);
    expect(await packsWritten(page)).toBe(1);
  });

  test('brings back unsaved changes after the page is gone', async ({ browser }) => {
    const author = await person(browser, 'Автор', 'desktop');
    await withPackOnDisk(author.page);
    await openEditorWithPack(author.page);
    const name = author.page.getByLabel(t('editor.tree.packName'));
    await name.fill('Незбережене');
    await name.press('Enter');
    await expect.poll(() => draftKept(author.page)).toBe(true);

    // Closing the page is what a crash looks like: nothing saved, nothing asked.
    await author.page.close();
    const page = await author.context.newPage();
    await withPackOnDisk(page);
    await page.goto('/');
    await page.getByRole('button', { name: t('menu.editor') }).click();
    await page.getByRole('button', { name: t('editor.restore.restore') }).click();

    await expect(page.getByLabel(t('editor.tree.packName'))).toHaveValue('Незбережене');
    await expect(page.getByRole('img', { name: t('editor.unsavedMark') })).toBeVisible();
  });
});

test('a phone gets no editor on the menu', async ({ browser }) => {
  const player = await person(browser, 'Гравець', 'phone');

  await player.page.goto('/');

  await expect(player.page.getByRole('button', { name: t('menu.newGame') })).toBeVisible();
  await expect(player.page.getByRole('button', { name: t('menu.editor') })).toHaveCount(0);
});
