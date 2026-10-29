import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { t } from '../support/i18n.ts';
import { person } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

const AUDIO_MODULE = fileURLToPath(new URL('../fixtures/audio-module', import.meta.url));

/** A short WAV of silence, on disk: a song for the pack author to add. */
function songOnDisk(): string {
  const rate = 8000;
  const header = new DataView(new ArrayBuffer(44));
  const text = (at: number, value: string) => {
    for (const [index, character] of [...value].entries()) {
      header.setUint8(at + index, character.charCodeAt(0));
    }
  };
  text(0, 'RIFF');
  header.setUint32(4, 36 + rate, true);
  text(8, 'WAVEfmt ');
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, rate, true);
  header.setUint32(28, rate, true);
  header.setUint16(32, 1, true);
  header.setUint16(34, 8, true);
  text(36, 'data');
  header.setUint32(40, rate, true);
  const bytes = new Uint8Array([
    ...new Uint8Array(header.buffer),
    ...new Uint8Array(rate).fill(128),
  ]);
  const path = join(mkdtempSync(join(tmpdir(), 'svoyak-song-')), 'song.wav');
  writeFileSync(path, bytes);
  return path;
}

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
