import { fileURLToPath } from 'node:url';
import { t } from '../support/i18n.ts';
import { songOnDisk } from '../support/media.ts';
import { person } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

const AUDIO_MODULE = fileURLToPath(new URL('../fixtures/audio-module', import.meta.url));

test("a module cell's song is added to the pack from the cell's own form, chosen there, and fills the fields about it", async ({
  browser,
}) => {
  const { page } = await person(browser, 'Author', 'desktop');
  // The tree, where a question's whole form opens; the editor starts in tiles otherwise.
  await page.addInitScript(() => window.localStorage.setItem('svoyak.editorView', 'tree'));
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.new'), exact: true })
    .first()
    .click();
  await page
    .getByRole('button', { name: t('editor.tree.expand') })
    .first()
    .click();
  await page.getByTitle(t('editor.tree.details')).nth(3).click();

  await page.getByRole('button', { name: t('editor.module.add') }).click();
  await page.getByLabel(t('moduleTest.folder')).setInputFiles(AUDIO_MODULE);
  const song = page.getByLabel('Song');
  await expect(song).toHaveValue('');
  await page
    .getByRole('button', { name: t('editor.question.addAudio') })
    .last()
    .click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: t('editor.question.fromDisk') }).click();
  await (await chooser).setFiles(songOnDisk(3, 'The Band - Our Song.wav'));

  // Chosen, the song names its artist and title, and plays from where the author sets it.
  await expect(song).toHaveValue('The Band - Our Song.wav');
  await expect(page.getByLabel('Artist')).toHaveValue('The Band');
  await expect(page.getByLabel('Title')).toHaveValue('Our Song');
  const start = page.getByLabel('Start');
  await expect(start).toHaveValue('0');
  await expect(page.getByRole('button', { name: t('editor.module.startHere') })).toBeVisible();
  await start.fill('1,5');
  await start.press('Enter');
  await expect(start).toHaveValue('1.5');
});
