import { t } from '../support/i18n.ts';
import { songOnDisk } from '../support/media.ts';
import { person } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

test('the media editor cuts a song from the disk into two parts, each saved to the disk, with no pack open', async ({
  browser,
}) => {
  const { page } = await person(browser, 'Author', 'desktop');
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page.getByRole('button', { name: t('mediaEditor.title') }).click();

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: t('mediaEditor.fromDisk') }).click();
  await (await chooser).setFiles(songOnDisk(3));
  await page.getByRole('button', { name: t('mediaEditor.addPart') }).click();
  await page.getByRole('button', { name: t('mediaEditor.addPart') }).click();
  await page.getByLabel(t('mediaEditor.from')).last().fill('1.5');
  const saved: string[] = [];
  page.on('download', (download) => saved.push(download.suggestedFilename()));
  await page.getByRole('button', { name: t('mediaEditor.save', { count: 2 }) }).click();

  await expect(page.getByText(t('mediaEditor.saved', { name: 'song — 2.wav' }))).toBeVisible();
  await expect(page.getByText(t('mediaEditor.saved', { name: 'song — 1.wav' }))).toBeVisible();
  expect(saved).toEqual(['song — 1.wav', 'song — 2.wav']);
});
