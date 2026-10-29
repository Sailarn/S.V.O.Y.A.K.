import { fileURLToPath } from 'node:url';
import { t } from '../support/i18n.ts';
import { songOnDisk } from '../support/media.ts';
import { person } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

const AUDIO_MODULE = fileURLToPath(new URL('../fixtures/audio-module', import.meta.url));

test("a module cell's song is added to the pack from the cell's own form, and chosen there", async ({
  browser,
}) => {
  const { page } = await person(browser, 'Автор', 'desktop');
  // The tree, where a question's whole form opens; the editor starts in tiles otherwise.
  await page.addInitScript(() => window.localStorage.setItem('svoyak.editorView', 'tree'));
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.new') })
    .first()
    .click();
  await page
    .getByRole('button', { name: t('editor.tree.expand') })
    .first()
    .click();
  await page.getByTitle(t('editor.tree.details')).nth(3).click();

  await page.getByRole('button', { name: t('editor.module.add') }).click();
  await page.getByLabel(t('moduleTest.folder')).setInputFiles(AUDIO_MODULE);
  const song = page.getByLabel('Пісня');
  await expect(song).toHaveValue('');
  await page
    .getByRole('button', { name: t('editor.question.addAudio') })
    .last()
    .click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: t('editor.question.fromDisk') }).click();
  await (await chooser).setFiles(songOnDisk());

  await expect(song).toHaveValue('song.wav');
});
