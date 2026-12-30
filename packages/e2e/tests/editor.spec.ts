import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { TEST_PACK } from '../support/globalSetup.ts';
import { t } from '../support/i18n.ts';
import { cell, next, PACK_INPUT, person, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

/** Pictures from the test pack's own sources, to add to a pack. */
const PICTURES = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'fixtures',
  'test-pack',
  'media',
  'Images',
);

/** Chrome's file pickers can't be driven by a test, so the page gets a stand-in: one file
 *  "on disk" holding the test pack, which every pick returns and every save writes into.
 *  Everything else — the working copy in private storage, locks, the store, the screen —
 *  is the browser's own. */
async function withPackOnDisk(page: Page, pack = TEST_PACK): Promise<void> {
  await page.addInitScript((packBase64: string) => {
    const bytes = Uint8Array.from(atob(packBase64), (character) => character.charCodeAt(0));
    const written: Blob[] = [];
    const handle = {
      kind: 'file',
      name: 'svoyak-test.siq',
      isSameEntry: async (other: unknown) => other === handle,
      getFile: async () => new File([written.at(-1) ?? bytes], 'svoyak-test.siq'),
      createWritable: async () => ({
        // A real file takes every byte before the write is done; a blob kept as it came
        // could point at storage the editor clears after saving.
        write: async (data: Blob) => {
          written.push(new Blob([await data.arrayBuffer()]));
        },
        close: async () => undefined,
      }),
      queryPermission: async () => 'granted',
    };
    // Most of these tests walk the tree; the editor starts in tiles otherwise (D-124).
    window.localStorage.setItem('svoyak.editorView', 'tree');
    Object.assign(window, {
      showOpenFilePicker: async () => [handle],
      showSaveFilePicker: async () => handle,
      writtenPacks: written,
    });
  }, readFileSync(pack).toString('base64'));
}

/** The last pack the editor wrote, as a file the game can be given. */
async function lastWrittenPack(page: Page): Promise<string> {
  const bytes = await page.evaluate(async () => {
    const packs = (window as unknown as { writtenPacks: Blob[] }).writtenPacks;
    const last = packs.at(-1);
    return last ? Array.from(new Uint8Array(await last.arrayBuffer())) : [];
  });
  const path = join(mkdtempSync(join(tmpdir(), 'svoyak-editor-')), 'saved.siq');
  writeFileSync(path, Uint8Array.from(bytes));
  return path;
}

/** Opens a row's properties: the pack's is the first. */
async function openDetails(page: Page, row = 0): Promise<void> {
  await page.getByTitle(t('editor.tree.details')).nth(row).click();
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
  await openDetails(page);
  await expect(page.getByLabel(t('editor.tree.packName'))).toBeVisible();
}

test.describe('the pack editor', () => {
  test('opens a pack, renames it, undoes and redoes, and saves it back', async ({ browser }) => {
    const author = await person(browser, 'Author', 'desktop');
    const { page } = author;
    await withPackOnDisk(page);
    const unsaved = page.getByRole('img', { name: t('editor.unsavedMark') });
    const name = page.getByLabel(t('editor.tree.packName'));

    await openEditorWithPack(page);
    const original = await name.inputValue();
    await expect(page.getByText('Basics', { exact: false }).first()).toBeVisible();
    await name.fill('Renamed pack');
    await name.press('Enter');

    await expect(page.getByRole('tab', { name: /Renamed pack/ })).toBeVisible();
    await expect(unsaved).toBeVisible();

    await page.keyboard.press('Control+z');
    await expect(name).toHaveValue(original);
    await expect(unsaved).toHaveCount(0);
    await page.keyboard.press('Control+Shift+z');
    await expect(name).toHaveValue('Renamed pack');

    await page.getByRole('button', { name: t('editor.save'), exact: true }).click();
    await expect(unsaved).toHaveCount(0);
    expect(await packsWritten(page)).toBe(1);
  });

  test('brings back unsaved changes after the page is gone', async ({ browser }) => {
    const author = await person(browser, 'Author', 'desktop');
    await withPackOnDisk(author.page);
    await openEditorWithPack(author.page);
    const name = author.page.getByLabel(t('editor.tree.packName'));
    await name.fill('Unsaved');
    await name.press('Enter');
    await expect.poll(() => draftKept(author.page)).toBe(true);

    // Closing the page is what a crash looks like: nothing saved, nothing asked.
    await author.page.close();
    const page = await author.context.newPage();
    await withPackOnDisk(page);
    await page.goto('/');
    await page.getByRole('button', { name: t('menu.editor') }).click();
    await page.getByRole('button', { name: t('editor.restore.restore') }).click();
    await openDetails(page);

    await expect(page.getByLabel(t('editor.tree.packName'))).toHaveValue('Unsaved');
    await expect(page.getByRole('img', { name: t('editor.unsavedMark') })).toBeVisible();
  });
});

test('a new pack is built, saved, and read by the game', { tag: '@smoke' }, async ({ browser }) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await withPackOnDisk(page);
  const counter = page.getByTitle(t('editor.counter'));
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();

  await page
    .getByRole('button', { name: t('editor.new'), exact: true })
    .first()
    .click();
  await expect(counter).toHaveText('0/97');
  await page
    .getByRole('button', { name: t('editor.tree.delete') })
    .first()
    .click();
  await expect(counter).toHaveText('0/67');
  await page.keyboard.press('Control+z');
  await expect(counter).toHaveText('0/97');
  await page.keyboard.press('Control+Shift+z');
  await expect(counter).toHaveText('0/67');
  await page
    .getByRole('button', { name: t('editor.tree.addQuestion') })
    .first()
    .click();
  await expect(counter).toHaveText('0/68');
  await openDetails(page);
  const name = page.getByLabel(t('editor.tree.packName'));
  await name.fill('My pack');
  await name.press('Enter');
  await page.getByRole('button', { name: t('editor.save'), exact: true }).click();
  await expect(page.getByRole('img', { name: t('editor.unsavedMark') })).toHaveCount(0);
  // Read before leaving: a new page starts the stand-in file afresh.
  const saved = await lastWrittenPack(page);

  await page.goto('/');
  await page.getByRole('button', { name: t('menu.newGame') }).click();
  await page.locator(PACK_INPUT).setInputFiles(saved);
  await expect(page.getByText(t('newGame.questionsCount', { count: 68 }))).toBeVisible();
  await expect(page.getByText('My pack').first()).toBeVisible();
});

test('a question is built with a picture and A–D options, and the game finds every file', async ({
  browser,
}) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await withPackOnDisk(page);
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.new'), exact: true })
    .first()
    .click();

  // The first theme opens; its first question's properties are the fourth row's.
  await page
    .getByRole('button', { name: t('editor.tree.expand') })
    .first()
    .click();
  await openDetails(page, 3);
  const prompt = page.getByLabel(t('editor.question.itemText'));
  await prompt.fill('What is in the picture?');
  await prompt.blur();
  await page
    .getByRole('button', { name: t('editor.question.addImage'), exact: true })
    .first()
    .click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: t('editor.question.fromDisk') }).click();
  await (await chooser).setFiles(join(PICTURES, 'circle.jpg'));
  await expect(page.getByRole('img', { name: 'circle.jpg' })).toBeVisible();

  await page
    .getByLabel(t('editor.question.answering'))
    .selectOption({ label: t('editor.question.answerSelect') });
  const options = [
    ['A', 'Circle'],
    ['B', 'Square'],
    ['C', 'Triangle'],
    ['D', 'Star'],
  ] as const;
  for (const [label, text] of options) {
    const option = page.getByLabel(label, { exact: true });
    await option.fill(text);
    await option.press('Enter');
  }
  await page.getByLabel(t('editor.question.rightOption')).selectOption('A');
  await page.getByRole('button', { name: t('editor.save'), exact: true }).click();
  await expect(page.getByRole('img', { name: t('editor.unsavedMark') })).toHaveCount(0);
  const saved = await lastWrittenPack(page);

  await page.goto('/');
  await page.getByRole('button', { name: t('menu.newGame') }).click();
  await page.locator(PACK_INPUT).setInputFiles(saved);
  await expect(page.getByText(t('newGame.questionsCount', { count: 97 }))).toBeVisible();
  await expect(page.getByText(t('newGame.packClean'))).toBeVisible();
});

/** Opens the editor with the test pack in one tab and a new pack in another, active. */
async function testPackAndNewPack(page: Page): Promise<void> {
  await openEditorWithPack(page);
  await page.getByRole('button', { name: t('editor.tabsMenu.label') }).click();
  await page.getByRole('button', { name: t('editor.tabsMenu.new'), exact: true }).click();
  await expect(page.getByTitle(t('editor.counter'))).toHaveText('0/97');
}

/** Selects an item by searching for what only it holds. */
async function findAndSelect(page: Page, text: string): Promise<void> {
  const search = page.getByLabel(t('editor.search.label'));
  await search.fill(text);
  await search.press('Enter');
  await search.blur();
}

test.describe('across packs', () => {
  test('a question with a picture is copied into another pack, picture and all', async ({
    browser,
  }) => {
    const author = await person(browser, 'Author', 'desktop');
    const { page } = author;
    await withPackOnDisk(page);
    await testPackAndNewPack(page);
    await page.getByRole('tab').first().click();

    await findAndSelect(page, 'point.jpg');
    await page.keyboard.press('Control+c');
    await page.getByRole('tab').nth(1).click();
    await openDetails(page, 2);
    await page.keyboard.press('Control+v');

    await expect(page.getByTitle(t('editor.counter'))).toHaveText('1/98');
    await page.getByRole('button', { name: t('editor.save'), exact: true }).click();
    await expect(page.getByRole('img', { name: t('editor.unsavedMark') })).toHaveCount(0);
    const saved = await lastWrittenPack(page);
    await page.goto('/');
    await page.getByRole('button', { name: t('menu.newGame') }).click();
    await page.locator(PACK_INPUT).setInputFiles(saved);
    await expect(page.getByText(t('newGame.questionsCount', { count: 98 }))).toBeVisible();
    await expect(page.getByText(t('newGame.packClean'))).toBeVisible();
  });

  test('a question dragged onto another pack’s tab moves there', async ({ browser }) => {
    const author = await person(browser, 'Author', 'desktop');
    const { page } = author;
    await withPackOnDisk(page);
    await testPackAndNewPack(page);
    await page.getByRole('tab').first().click();
    await findAndSelect(page, 'point.jpg');
    const questionRow = page.locator('[aria-current="true"]').locator('xpath=..');
    const before = await page.getByTitle(t('editor.counter')).textContent();

    await questionRow.hover();
    await page.mouse.down();
    await page.getByRole('tab').nth(1).hover();
    await page
      .getByRole('tab')
      .nth(1)
      .hover({ position: { x: 10, y: 10 } });
    await page.getByTitle(t('editor.tree.details')).nth(2).hover();
    await page.mouse.up();

    await expect(page.getByTitle(t('editor.counter'))).toHaveText('1/98');
    await page.getByRole('tab').first().click();
    await expect(page.getByTitle(t('editor.counter'))).not.toHaveText(before ?? '');
  });
});

test('in tiles, a question dragged onto another pack’s tab lands where it is dropped', async ({
  browser,
}) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await withPackOnDisk(page);
  await testPackAndNewPack(page);
  await page.getByRole('button', { name: t('editor.view.tiles') }).click();
  await page.getByRole('tab').first().click();
  const counter = page.getByTitle(t('editor.counter'));
  const before = await counter.textContent();

  await page.getByRole('button', { name: '100', exact: true }).first().hover();
  await page.mouse.down();
  await page.getByRole('tab').nth(1).hover();
  await page
    .getByRole('tab')
    .nth(1)
    .hover({ position: { x: 10, y: 10 } });
  await page.getByRole('button', { name: '300', exact: true }).first().hover();
  await page.mouse.up();

  await expect(counter).toHaveText('1/98');
  await page.getByRole('tab').first().click();
  await expect(counter).not.toHaveText(before ?? '');
});

/** Drags one element onto another with the mouse, as a person would. */
async function dragOnto(page: Page, from: Locator, to: Locator): Promise<void> {
  await from.hover();
  await page.mouse.down();
  await to.hover({ position: { x: 5, y: 5 } });
  await to.hover();
  await page.mouse.up();
}

test("a pack's tab drags to another place along the row", async ({ browser }) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await withPackOnDisk(page);
  await testPackAndNewPack(page);
  const tabs = page.getByRole('tablist').first().getByRole('tab');
  await expect(tabs.nth(1)).toContainText(t('editor.newPack.name'));

  await dragOnto(page, tabs.nth(1), tabs.nth(0));

  await expect(tabs.nth(0)).toContainText(t('editor.newPack.name'));
  await expect(tabs.nth(1)).not.toContainText(t('editor.newPack.name'));
});

test("in tiles, a round folds and stays folded across tabs; the selection's round is marked", async ({
  browser,
}) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await withPackOnDisk(page);
  await testPackAndNewPack(page);
  await page.getByRole('button', { name: t('editor.view.tiles') }).click();
  const tabs = page.getByRole('tablist').first().getByRole('tab');
  const firstRoundFolded = page.getByText(t('editor.tiles.folded', { themes: 6, questions: 30 }));

  await page
    .getByRole('button', { name: t('editor.tree.collapse') })
    .first()
    .click();
  await page.getByRole('button', { name: '200', exact: true }).first().click();

  await expect(firstRoundFolded).toBeVisible();
  await expect(page.locator('section[aria-current="true"]')).toContainText(
    t('editor.newPack.round', { number: 2 }),
  );
  await tabs.nth(0).click();
  await tabs.nth(1).click();
  await expect(firstRoundFolded).toBeVisible();
  await page
    .getByRole('button', { name: t('editor.tree.expand') })
    .first()
    .click();
  await expect(firstRoundFolded).toHaveCount(0);
});

test.describe('moving inside one pack', () => {
  test('in tiles, a question dropped on another theme moves to its end, one undo away', async ({
    browser,
  }) => {
    const author = await person(browser, 'Author', 'desktop');
    const { page } = author;
    await page.goto('/');
    await page.getByRole('button', { name: t('menu.editor') }).click();
    await page
      .getByRole('button', { name: t('editor.new'), exact: true })
      .first()
      .click();
    // A theme's row is what holds its «+» tile.
    const row = (theme: number) =>
      page.getByTitle(t('editor.tree.addQuestion')).nth(theme).locator('xpath=..');
    const hundreds = (theme: number) =>
      row(theme).getByRole('button', { name: '100', exact: true });

    await dragOnto(page, hundreds(0), row(2).getByRole('button').first());

    await expect(hundreds(0)).toHaveCount(0);
    await expect(hundreds(2)).toHaveCount(2);
    await expect(hundreds(2).last()).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Control+z');
    await expect(hundreds(0)).toHaveCount(1);
    await expect(hundreds(2)).toHaveCount(1);
  });

  test('in the tree, a question dropped on another theme moves there', async ({ browser }) => {
    const author = await person(browser, 'Author', 'desktop');
    const { page } = author;
    await withPackOnDisk(page);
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
    const firstQuestion = page.getByTitle(t('editor.tree.details')).nth(3).locator('xpath=..');
    const secondTheme = page.getByTitle(t('editor.tree.details')).nth(8).locator('xpath=..');

    await dragOnto(page, firstQuestion, secondTheme);

    await expect(page.locator('[aria-current="true"]')).toContainText('100');
    await expect(page.getByLabel(t('editor.tree.price'))).toHaveValue('100');
  });
});

test('in the tree, only the row under the pointer is lit and shows its buttons', async ({
  browser,
}) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await withPackOnDisk(page);
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.new'), exact: true })
    .first()
    .click();
  await page.getByRole('button', { name: t('editor.view.tree') }).click();
  const row = (index: number) =>
    page.getByTitle(t('editor.tree.details')).nth(index).locator('xpath=..');
  const background = (index: number) =>
    row(index).evaluate((element) => getComputedStyle(element).backgroundColor);
  const buttons = (index: number) =>
    row(index)
      .getByRole('button', { name: t('editor.tree.delete') })
      .locator('xpath=..');
  const plain = await background(4);

  // Opened, a theme is the selected row; the pointer then goes to another one.
  await openDetails(page, 2);
  await row(4).hover();

  await expect(buttons(4)).toHaveCSS('opacity', '1');
  await expect(buttons(2)).toHaveCSS('opacity', '0');
  expect(await background(4)).not.toBe(plain);
  expect(await background(4)).not.toBe(await background(2));
});

test('in the tree, an opened theme is open whole: its arrow points down, its card is clear of the row', async ({
  browser,
}) => {
  const { page } = await person(browser, 'Author', 'desktop');
  await withPackOnDisk(page);
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.new'), exact: true })
    .first()
    .click();
  await page.getByRole('button', { name: t('editor.view.tree') }).click();
  const row = page.getByTitle(t('editor.tree.details')).nth(2).locator('xpath=..');
  const themeName = page.getByLabel(t('editor.tree.themeName'));
  await expect(row.getByRole('button', { name: t('editor.tree.expand') })).toBeVisible();

  await openDetails(page, 2);

  const arrow = row.getByRole('button', { name: t('editor.tree.collapse') });
  await expect(arrow).toBeVisible();
  const above = await row.boundingBox();
  const card = await row.locator('xpath=following-sibling::div').boundingBox();
  expect((card?.y ?? 0) - (above ? above.y + above.height : 0)).toBeGreaterThanOrEqual(8);

  await arrow.click();
  await expect(themeName).toHaveCount(0);
  await expect(row.getByRole('button', { name: t('editor.tree.expand') })).toBeVisible();
});

test('a warning jumps to its question', async ({ browser }) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await withPackOnDisk(page);
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.new'), exact: true })
    .first()
    .click();

  const [warningsWord = ''] = t('editor.check.title', { count: 'N' }).split('N');
  await page.getByRole('button', { name: new RegExp(`^${warningsWord}`) }).click();
  await page
    .getByRole('button', { name: new RegExp(t('editor.check.nothingToAsk')) })
    .first()
    .click();

  await expect(page.getByLabel(t('editor.tree.price'))).toBeVisible();
  await expect(page.locator('[aria-current="true"]')).toContainText('100');
});

test('the side panel lists the pack’s pictures and how often each is used', async ({ browser }) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await withPackOnDisk(page);
  await openEditorWithPack(page);

  await page.getByRole('button', { name: t('editor.panel.toggle') }).click();

  await expect(page.getByText('point.jpg')).toBeVisible();
  await expect(page.getByText(t('editor.panel.uses', { count: 1 })).first()).toBeVisible();
});

test('the tiles view opens a question from its tile', async ({ browser }) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await withPackOnDisk(page);
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.new'), exact: true })
    .first()
    .click();

  await page.getByRole('button', { name: t('editor.view.tiles') }).click();
  await expect(page.getByText(t('editor.tiles.choose'))).toBeVisible();
  await page.getByRole('button', { name: '300', exact: true }).first().click();

  await expect(page.getByLabel(t('editor.tree.price'))).toHaveValue('300');
});

test('the typography fix makes dots an ellipsis and quotes «», one undo away', async ({
  browser,
}) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await withPackOnDisk(page);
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
  await openDetails(page, 3);
  const prompt = page.getByLabel(t('editor.question.itemText'));
  await prompt.fill('He said "wait..."');
  await prompt.blur();

  await page.getByRole('button', { name: t('editor.actions.title') }).click();
  await page.getByRole('button', { name: t('editor.actions.typography') }).click();

  await expect(prompt).toHaveValue('He said «wait…»');
  await page.keyboard.press('Control+z');
  await expect(prompt).toHaveValue('He said "wait..."');
});

function hasFfmpeg(): boolean {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** A second of silence as a WAV: a sound in a format that doesn't play everywhere. */
function silentWav(): Uint8Array {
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
  return new Uint8Array([...new Uint8Array(header.buffer), ...new Uint8Array(rate).fill(128)]);
}

/** A pack with a picture linked from `origin` and a WAV: both things normalizing fixes. */
function packNeedingNormalizing(origin: string): string {
  const question = (price: number, item: string) =>
    `<question price="${price}"><params><param name="question" type="content"><item>Look</item>${item}</param></params><right><answer>A</answer></right></question>`;
  const questions = [
    question(100, `<item type="image">${origin}/boat.jpg</item>`),
    question(200, '<item type="audio" isRef="True">tone.wav</item>'),
  ].join('');
  const xml = `<?xml version="1.0" encoding="utf-8"?><package name="Links" version="5"><rounds><round name="R"><themes><theme name="T"><questions>${questions}</questions></theme></themes></round></rounds></package>`;
  const path = join(mkdtempSync(join(tmpdir(), 'svoyak-links-')), 'links.siq');
  writeFileSync(path, zipSync({ 'content.xml': strToU8(xml), 'Audio/tone.wav': silentWav() }));
  return path;
}

test('a pack with a link and a WAV is normalized, and the game finds every file', async ({
  browser,
}) => {
  test.skip(!hasFfmpeg(), 'needs ffmpeg on this machine');
  const picture = readFileSync(join(PICTURES, 'circle.jpg'));
  const internet = createServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'image/jpeg' }).end(picture);
  });
  await new Promise<void>((resolve) => internet.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(internet.address() as AddressInfo).port}`;
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await withPackOnDisk(page, packNeedingNormalizing(origin));

  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.open') })
    .first()
    .click();
  await expect(page.getByText(t('editor.normalize.links', { count: 1 }))).toBeVisible();
  await page.getByRole('button', { name: t('editor.normalize.start'), exact: true }).click();
  await page.getByRole('button', { name: t('editor.normalize.close'), exact: true }).click();
  await expect(page.getByText(t('editor.check.clean'))).toBeVisible();
  await page.getByRole('button', { name: t('editor.save'), exact: true }).click();
  await expect(page.getByRole('img', { name: t('editor.unsavedMark') })).toHaveCount(0);
  const saved = await lastWrittenPack(page);
  internet.close();

  await page.goto('/');
  await page.getByRole('button', { name: t('menu.newGame') }).click();
  await page.locator(PACK_INPUT).setInputFiles(saved);
  await expect(page.getByText(t('newGame.questionsCount', { count: 2 })).first()).toBeVisible();
  await expect(page.getByText(t('newGame.packClean'))).toBeVisible();
});

/** A pack with one question showing a photo saved as a 6 MB PNG: nothing see-through,
 *  under the size cap — only writing it as a JPEG makes it smaller. */
function packWithBigPhoto(): string {
  const folder = mkdtempSync(join(tmpdir(), 'svoyak-photo-'));
  const photo = join(folder, 'shot.png');
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'mandelbrot=s=2000x1200,noise=alls=12:allf=t',
    '-frames:v',
    '1',
    photo,
  ]);
  const xml = `<?xml version="1.0" encoding="utf-8"?><package name="Photo" version="5"><rounds><round name="R"><themes><theme name="T"><questions><question price="100"><params><param name="question" type="content"><item>Look</item><item type="image" isRef="True">shot.png</item></param></params><right><answer>A</answer></right></question></questions></theme></themes></round></rounds></package>`;
  const path = join(folder, 'photo.siq');
  writeFileSync(
    path,
    zipSync({ 'content.xml': strToU8(xml), 'Images/shot.png': readFileSync(photo) }),
  );
  return path;
}

test('a photo saved as a big PNG is normalized into a JPEG under the limit', async ({
  browser,
}) => {
  test.skip(!hasFfmpeg(), 'needs ffmpeg on this machine');
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await withPackOnDisk(page, packWithBigPhoto());
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.open') })
    .first()
    .click();
  await expect(page.getByText(t('editor.normalize.largePictures', { count: 1 }))).toBeVisible();

  await page.getByRole('button', { name: t('editor.normalize.start'), exact: true }).click();
  await page.getByRole('button', { name: t('editor.normalize.close'), exact: true }).click();

  await expect(page.getByText(t('editor.check.clean'))).toBeVisible();
  await page.getByRole('button', { name: t('editor.save'), exact: true }).click();
  await expect(page.getByRole('img', { name: t('editor.unsavedMark') })).toHaveCount(0);
  const saved = await lastWrittenPack(page);
  const files = Object.keys(unzipSync(readFileSync(saved)));
  expect(files).toContain('Images/shot.jpg');
  expect(files).not.toContain('Images/shot.png');
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.newGame') }).click();
  await page.locator(PACK_INPUT).setInputFiles(saved);
  await expect(page.getByText(t('newGame.packClean'))).toBeVisible();
});

test('the pack’s files list scrolls, keeps its rows whole and stays on screen', async ({
  browser,
}) => {
  const clips = Object.fromEntries(
    Array.from({ length: 20 }, (_, index) => [`Video/clip-number-${index + 1}.mp4`, strToU8('x')]),
  );
  const xml = `<?xml version="1.0" encoding="utf-8"?><package name="Clips" version="5"><rounds><round name="R"><themes><theme name="T"><questions><question price="100"><params><param name="question" type="content"><item /></param></params><right><answer /></right></question></questions></theme></themes></round></rounds></package>`;
  const path = join(mkdtempSync(join(tmpdir(), 'svoyak-clips-')), 'clips.siq');
  writeFileSync(path, zipSync({ 'content.xml': strToU8(xml), ...clips }));
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await withPackOnDisk(page, path);
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.open') })
    .first()
    .click();
  await page.getByRole('button', { name: t('editor.view.tiles') }).click();
  await page.getByRole('button', { name: '100', exact: true }).click();

  await page
    .getByRole('button', { name: t('editor.question.addVideo') })
    .first()
    .click();

  const viewport = page.viewportSize();
  const rows = page.getByRole('button', { name: /^clip-number-/ });
  await expect(rows).toHaveCount(20);
  const first = await rows.first().boundingBox();
  const popup = await rows.first().locator('xpath=..').boundingBox();
  expect(first?.height).toBeGreaterThan(30);
  expect(popup && viewport && popup.x + popup.width).toBeLessThanOrEqual(viewport?.width ?? 0);
  await rows.last().scrollIntoViewIfNeeded();
  await expect(rows.last()).toBeInViewport();
  await rows.last().click();
  await expect(page.getByRole('button', { name: /^clip-number-/ })).toHaveCount(0);
});

test('the preview shows a question step by step, on the host’s screen and on a player’s', async ({
  browser,
}) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await withPackOnDisk(page);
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
  await openDetails(page, 3);
  const prompt = page.getByLabel(t('editor.question.itemText'));
  await prompt.fill('What is in the picture?');
  await prompt.blur();
  await page
    .getByRole('button', { name: t('editor.question.addImage'), exact: true })
    .first()
    .click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: t('editor.question.fromDisk') }).click();
  await (await chooser).setFiles(join(PICTURES, 'circle.jpg'));
  const right = page.getByLabel(new RegExp(`^${t('editor.question.right')}`));
  await right.fill('Circle');
  await right.blur();

  await page.getByRole('button', { name: t('editor.preview.open') }).click();
  const preview = page.getByRole('dialog', { name: t('editor.preview.title') });
  const next = preview.getByRole('button', { name: t('editor.preview.next'), exact: true });

  // The host's screen first: the answer is beside the stage before anything is asked.
  await expect(preview.locator('aside').getByText('Circle')).toBeVisible();
  await expect(preview.getByText('What is in the picture?')).toHaveCount(0);
  await next.click();
  await expect(preview.getByText('What is in the picture?')).toBeVisible();
  await next.click();
  await expect(preview.getByRole('button', { name: t('board.options.magnify') })).toBeVisible();

  // A player's screen has the buzzer and no answer; the timer starts with one more «Next».
  await preview
    .getByRole('button', { name: t('moduleTest.player', { seat: 1 }), exact: true })
    .click();
  await expect(preview.getByText('Circle')).toHaveCount(0);
  await next.click();
  await expect(
    preview.getByRole('button', { name: t('board.buzz.armed'), exact: true }),
  ).toBeVisible();
  await next.click();
  await expect(preview.getByText('Circle').first()).toBeVisible();
  await expect(next).toBeDisabled();

  await preview.getByRole('button', { name: t('editor.preview.restart') }).click();
  await expect(preview.getByText('Circle')).toHaveCount(0);
  await expect(next).toBeEnabled();
  await preview.getByRole('button', { name: t('editor.preview.close') }).click();
  await expect(preview).toHaveCount(0);
});

test('a question opens at a glance; an empty one opens in full', async ({ browser }) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.new'), exact: true })
    .first()
    .click();
  const tile = (price: string) => page.getByRole('button', { name: price, exact: true }).first();
  const fullTab = page.getByRole('tab', { name: t('editor.summary.full') });
  const panel = page.locator('aside');
  await tile('100').click();
  await expect(fullTab).toHaveAttribute('aria-selected', 'true');
  const write = async (label: string | RegExp, text: string) => {
    const field = page.getByLabel(label);
    await field.fill(text);
    await field.blur();
  };
  await write(t('editor.question.itemText'), 'The capital of France?');
  await write(new RegExp(`^${t('editor.question.right')}`), 'Paris');
  await write(t('editor.question.wrong'), 'Lyon');
  await write(t('editor.question.hostComment'), 'Accept «Paname» too');

  await tile('200').click();
  await tile('100').click();

  await expect(page.getByRole('tab', { name: t('editor.summary.brief') })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(panel.getByText('The capital of France?')).toBeVisible();
  await expect(panel.getByText('Paris')).toBeVisible();
  await expect(panel.getByText('Lyon')).toBeVisible();
  await expect(panel.getByText('Accept «Paname» too')).toBeVisible();
  await expect(page.getByLabel(t('editor.tree.price'))).toHaveCount(0);
  await fullTab.click();
  await expect(page.getByLabel(t('editor.tree.price'))).toHaveValue('100');
});

test('a theme marked to be played in order opens one question at a time in the game', async ({
  browser,
}) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await withPackOnDisk(page);
  await openEditorWithPack(page);
  await page
    .getByRole('button', { name: t('editor.tree.expand') })
    .first()
    .click();
  await page.getByRole('button', { name: /Content/ }).click();
  await page.getByRole('switch', { name: t('editor.tree.sequential') }).check();
  await expect(page.getByRole('img', { name: t('editor.tree.sequential') })).toBeVisible();
  await page.getByRole('button', { name: t('editor.save'), exact: true }).click();
  await expect(page.getByRole('img', { name: t('editor.unsavedMark') })).toHaveCount(0);
  const saved = await lastWrittenPack(page);
  const { desktopHost, desktopPlayer } = await seatTable(browser, saved);
  const second = cell(desktopPlayer.page, 'Content', 200);

  await expect(second).toHaveAttribute('aria-disabled', 'true');
  await expect(cell(desktopPlayer.page, 'Answers', 200)).not.toHaveAttribute('aria-disabled');
  await desktopHost.page.getByRole('button', { name: t('tools.short') }).click();
  await desktopHost.page
    .getByRole('button', { name: new RegExp(t('tools.items.board.title')) })
    .click();
  await cell(desktopHost.page, 'Content', 100).click();
  await desktopHost.page.getByRole('button', { name: t('tools.board.done') }).click();

  await expect(second).not.toHaveAttribute('aria-disabled');
  await second.click();
  await expect(
    desktopHost.page.getByRole('button', { name: t('board.next'), exact: true }),
  ).toBeVisible();
  await next(desktopHost);
});

/** A pack of a cat with a price to choose, and an auction. */
function packWithCatAndAuction(): string {
  const asked = (text: string) =>
    `<param name="question" type="content"><item>${text}</item></param>`;
  const cat = `<question price="100" type="secret"><params><param name="price" type="numberSet"><numberSet minimum="200" maximum="400" step="100"/></param>${asked('Who meows?')}</params><right><answer>Cat</answer></right></question>`;
  const auction = `<question price="200" type="stake"><params>${asked('Who pays most?')}</params><right><answer>Bidder</answer></right></question>`;
  const xml = `<?xml version="1.0" encoding="utf-8"?><package name="Kinds" version="5"><rounds><round name="R"><themes><theme name="Animals"><questions>${cat}${auction}</questions></theme></themes></round></rounds></package>`;
  const path = join(mkdtempSync(join(tmpdir(), 'svoyak-kinds-')), 'kinds.siq');
  writeFileSync(path, zipSync({ 'content.xml': strToU8(xml) }));
  return path;
}

test('in the preview a cat and an auction show each of their screens once, and the host may act on them', async ({
  browser,
}) => {
  const { page } = await person(browser, 'Author', 'desktop');
  await withPackOnDisk(page, packWithCatAndAuction());
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.open') })
    .first()
    .click();
  await page.getByRole('button', { name: t('editor.view.tiles') }).click();
  await page.getByRole('button', { name: /^100/ }).click();
  await page.getByRole('button', { name: t('editor.preview.open') }).click();
  const preview = page.getByRole('dialog', { name: t('editor.preview.title') });
  const next = preview.getByRole('button', { name: t('editor.preview.next'), exact: true });

  await next.click();
  await expect(preview.getByText(t('board.secret.titles.secret'))).toBeVisible();
  await next.click();
  await expect(preview.getByText(t('board.secret.priceTitle')).first()).toBeVisible();
  await preview.getByRole('button', { name: t('board.secret.playFor', { amount: 200 }) }).click();
  await expect(preview.getByText('Who meows?')).toBeVisible();
  await expect(preview.getByText('200', { exact: true })).toBeVisible();
  await next.click();
  await next.click();
  await expect(next).toBeDisabled();
  await preview.getByRole('button', { name: t('editor.preview.close') }).click();

  await page.getByRole('button', { name: /^200/ }).click();
  await page.getByRole('button', { name: t('editor.preview.open') }).click();
  await next.click();
  await expect(preview.getByText(t('board.kinds.stake.rule'))).toBeVisible();
  await next.click();
  await expect(preview.getByText(t('board.stake.noBidYet'))).toBeVisible();
  await next.click();
  await expect(preview.getByText('Who pays most?')).toBeVisible();
});

/** A pack of one question: a long line to read above four picture options. */
function packWithPictureOptions(): string {
  const line =
    'Which of these people once rode a bicycle across three countries for a bet, and then spent years explaining it to everyone who asked?';
  const options = ['A', 'B', 'C', 'D']
    .map(
      (label) =>
        `<param name="${label}" type="content"><item type="image" isRef="True">option-${label.toLowerCase()}.jpg</item></param>`,
    )
    .join('');
  const xml = `<?xml version="1.0" encoding="utf-8"?><package name="Options" version="5"><rounds><round name="R"><themes><theme name="Long questions"><questions><question price="100"><params><param name="question" type="content"><item>${line}</item></param><param name="answerType">select</param><param name="answerOptions" type="group">${options}</param></params><right><answer>A</answer></right></question></questions></theme></themes></round></rounds></package>`;
  const pictures = Object.fromEntries(
    ['a', 'b', 'c', 'd'].map((letter) => [
      `Images/option-${letter}.jpg`,
      readFileSync(join(PICTURES, `option-${letter}.jpg`)),
    ]),
  );
  const path = join(mkdtempSync(join(tmpdir(), 'svoyak-options-')), 'options.siq');
  writeFileSync(path, zipSync({ 'content.xml': strToU8(xml), ...pictures }));
  return path;
}

test('the question above picture options is never cut off in the preview', async ({ browser }) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await page.setViewportSize({ width: 1280, height: 640 });
  await withPackOnDisk(page, packWithPictureOptions());
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.open') })
    .first()
    .click();
  await page
    .getByRole('button', { name: t('editor.tree.expand') })
    .first()
    .click();
  await openDetails(page, 3);
  await page.getByRole('button', { name: t('editor.preview.open') }).click();
  const preview = page.getByRole('dialog', { name: t('editor.preview.title') });
  const next = preview.getByRole('button', { name: t('editor.preview.next'), exact: true });
  const line = preview.getByText(/a bicycle across three countries/);

  await expect(next).toBeEnabled();
  while (await next.isEnabled()) {
    if (await preview.getByRole('button', { name: /^D/ }).isVisible()) break;
    await next.click();
  }

  await expect(preview.getByRole('button', { name: /^D/ })).toBeVisible();
  await line.scrollIntoViewIfNeeded();
  await expect(line).toBeInViewport({ ratio: 1 });
});

test('the prices form starts from the round: 200 by 200 in the second', async ({ browser }) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.new'), exact: true })
    .first()
    .click();
  const roundTwo = page.locator('section').filter({
    hasText: t('editor.newPack.round', { number: 2 }),
  });

  await roundTwo
    .getByRole('button', { name: t('editor.tree.untitled'), exact: true })
    .first()
    .click();

  await expect(page.getByLabel(t('editor.prices.base'))).toHaveValue('200');
  await expect(page.getByLabel(t('editor.prices.step'))).toHaveValue('200');
});

test('a picture in the short card keeps its shape and opens full screen', async ({ browser }) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.new'), exact: true })
    .first()
    .click();
  await page.getByRole('button', { name: '100', exact: true }).first().click();
  await page
    .getByRole('button', { name: t('editor.question.addImage'), exact: true })
    .first()
    .click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: t('editor.question.fromDisk') }).click();
  await (await chooser).setFiles(join(PICTURES, 'option-a.jpg'));
  await page.getByRole('tab', { name: t('editor.summary.brief') }).click();
  const zoom = page.getByRole('button', {
    name: t('editor.question.zoom', { name: 'option-a.jpg' }),
  });

  const box = await zoom.locator('img').boundingBox();
  await zoom.click();

  expect(box && Math.abs(box.width / box.height - 800 / 500)).toBeLessThan(0.02);
  await expect(page.getByRole('dialog', { name: 'option-a.jpg' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'option-a.jpg' })).toHaveCount(0);
});

test('a linked picture shows in the short card, marked as a link', async ({ browser }) => {
  const picture = readFileSync(join(PICTURES, 'circle.jpg'));
  const internet = createServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'image/jpeg' }).end(picture);
  });
  await new Promise<void>((resolve) => internet.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(internet.address() as AddressInfo).port}`;
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await withPackOnDisk(page, packNeedingNormalizing(origin));
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.open') })
    .first()
    .click();
  await page.getByRole('button', { name: t('editor.normalize.later') }).click();
  await page.getByRole('button', { name: t('editor.view.tiles') }).click();
  const url = `${origin}/boat.jpg`;

  await page.getByRole('button', { name: '100', exact: true }).first().click();

  await expect(page.getByText(t('editor.question.link', { url }))).toBeVisible();
  const linked = page.getByRole('img', { name: url });
  await expect(linked).toBeVisible();
  await expect
    .poll(() => linked.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  internet.close();
});

test("a theme's question asks a question that has only a picture", async ({ browser }) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.new'), exact: true })
    .first()
    .click();
  await page
    .getByRole('button', { name: t('editor.tree.untitled'), exact: true })
    .first()
    .click();
  const line = page.getByLabel(t('editor.tree.themeQuestion'));
  await line.fill('Who is in the photo?');
  await line.press('Enter');
  await page.getByRole('button', { name: '100', exact: true }).first().click();
  await page
    .getByRole('button', { name: t('editor.question.addImage'), exact: true })
    .first()
    .click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: t('editor.question.fromDisk') }).click();
  await (await chooser).setFiles(join(PICTURES, 'circle.jpg'));

  await page.getByRole('tab', { name: t('editor.summary.brief') }).click();

  await expect(page.locator('aside').getByText('Who is in the photo?')).toBeVisible();
  await expect(page.locator('aside').getByText(t('editor.summary.fromTheme'))).toBeVisible();
  await page.getByRole('button', { name: t('editor.preview.open') }).click();
  const preview = page.getByRole('dialog', { name: t('editor.preview.title') });
  await preview.getByRole('button', { name: t('editor.preview.next'), exact: true }).click();
  await expect(preview.getByText('Who is in the photo?')).toBeVisible();
});

test('tiles come first: «+» adds, the panel edits and deletes', async ({ browser }) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.new'), exact: true })
    .first()
    .click();
  const counter = page.getByTitle(t('editor.counter'));
  await expect(page.getByRole('button', { name: t('editor.view.tiles') })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(
    page
      .getByRole('group', { name: t('editor.view.label') })
      .getByRole('button')
      .first(),
  ).toHaveAccessibleName(t('editor.view.tiles'));

  await page
    .getByRole('button', { name: t('editor.tree.addQuestion') })
    .first()
    .click();
  await expect(counter).toHaveText('0/98');
  await page.getByRole('button', { name: '600', exact: true }).first().click();
  await expect(page.getByLabel(t('editor.tree.price'))).toHaveValue('600');
  await page.getByRole('button', { name: t('editor.tree.delete') }).click();
  await expect(counter).toHaveText('0/97');
  await expect(page.getByText(t('editor.tiles.choose'))).toBeVisible();

  await page
    .getByRole('button', { name: t('editor.tree.addTheme') })
    .first()
    .click();
  await page.getByRole('button', { name: t('editor.tree.addRound') }).click();
  await page.getByRole('button', { name: t('editor.newPack.round', { number: 5 }) }).click();
  await expect(page.getByLabel(t('editor.tree.roundName'))).toHaveValue(
    t('editor.newPack.round', { number: 5 }),
  );
});

test('closing a changed pack asks with three buttons on one line, inside the dialog', async ({
  browser,
}) => {
  const author = await person(browser, 'Author', 'desktop');
  const { page } = author;
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.new'), exact: true })
    .first()
    .click();

  await page
    .getByRole('button', { name: t('editor.closePack', { name: t('editor.newPack.name') }) })
    .click();

  // The box itself: the backdrop around it is a cancel button too.
  const panel = page.getByRole('alertdialog').locator('div').first();
  const box = await panel.boundingBox();
  const buttons = await Promise.all(
    [t('editor.unsaved.discard'), t('editor.unsaved.cancel'), t('editor.unsaved.save')].map(
      (name) => panel.getByRole('button', { name, exact: true }).boundingBox(),
    ),
  );
  const tops = new Set(buttons.map((button) => Math.round(button?.y ?? -1)));
  expect(tops.size).toBe(1);
  for (const button of buttons) {
    expect(button && box && button.x >= box.x && button.x + button.width <= box.x + box.width).toBe(
      true,
    );
  }
});

/** A spot question on a picture 800 wide and 500 high, its answer not naming that shape, as our
 *  own editor writes it. */
function packWithSpot(): string {
  const xml = `<?xml version="1.0" encoding="utf-8"?><package name="Spot" version="5"><rounds><round name="R"><themes><theme name="T"><questions><question price="100"><params><param name="question" type="content"><item>Tap the square</item><item type="image" isRef="True">point.jpg</item></param><param name="answerType">point</param><param name="answerDeviation">0.05</param></params><right><answer>0.5,0.5</answer></right></question></questions></theme></themes></round></rounds></package>`;
  const path = join(mkdtempSync(join(tmpdir(), 'svoyak-spot-')), 'spot.siq');
  const picture = readFileSync(join(PICTURES, 'point.jpg'));
  writeFileSync(path, zipSync({ 'content.xml': strToU8(xml), 'Images/point.jpg': picture }));
  return path;
}

test('a question’s right spot is aimed at in a large window, its circle no bigger than the picture', async ({
  browser,
}) => {
  const { page } = await person(browser, 'Author', 'desktop');
  await withPackOnDisk(page, packWithSpot());
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.editor') }).click();
  await page
    .getByRole('button', { name: t('editor.open') })
    .first()
    .click();
  await page.getByRole('button', { name: t('editor.view.tiles') }).click();
  await page.getByRole('button', { name: '100', exact: true }).click();

  // At a glance the answer is the picture itself, which opens full screen as in a game.
  await expect(page.getByRole('tab', { name: t('editor.summary.brief') })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('button', { name: t('board.point.fullScreen') })).toBeVisible();

  await page.getByRole('tab', { name: t('editor.summary.full') }).click();
  await page.getByRole('button', { name: t('editor.question.spotEnlarge') }).click();
  const large = page.getByRole('dialog', { name: t('editor.question.spot') });
  const picture = large.getByRole('button', { name: t('editor.question.spot'), exact: true });
  const box = await picture.boundingBox();
  if (!box) throw new Error('no picture in the window');
  await picture.click({ position: { x: box.width * 0.75, y: box.height * 0.7 } });

  const across = large.getByLabel(t('editor.question.spotX'), { exact: true });
  const down = large.getByLabel(t('editor.question.spotY'), { exact: true });
  await expect.poll(async () => Number(await across.inputValue())).toBeCloseTo(0.75, 2);
  await expect.poll(async () => Number(await down.inputValue())).toBeCloseTo(0.7, 2);

  // A circle as high as the picture, measured by its width: 500 / 800 / 2.
  const tolerance = large.getByLabel(t('editor.question.deviation'));
  for (const typed of ['0.9', '0.4']) {
    await tolerance.fill(typed);
    await tolerance.press('Enter');
    await expect(tolerance).toHaveValue('0.312');
  }
  const size = large.getByRole('slider', { name: t('editor.question.spotSize') });
  await size.press('Home');
  await expect(tolerance).toHaveValue('0.02');

  await page.keyboard.press('Escape');
  await expect(large).toHaveCount(0);
  await page.getByRole('button', { name: t('editor.save'), exact: true }).click();
  await expect(page.getByRole('img', { name: t('editor.unsavedMark') })).toHaveCount(0);
  const content = unzipSync(readFileSync(await lastWrittenPack(page)))['content.xml'];
  const saved = strFromU8(content ?? new Uint8Array());
  expect(saved).toMatch(/<answer>0\.7[45]\d*,0\.(69|7)\d*<\/answer>/);
  expect(saved).toMatch(/name="answerDeviation"[^>]*>0\.02</);
});

test('a phone gets no editor on the menu', async ({ browser }) => {
  const player = await person(browser, 'Player', 'phone');

  await player.page.goto('/');

  await expect(player.page.getByRole('button', { name: t('menu.newGame') })).toBeVisible();
  await expect(player.page.getByRole('button', { name: t('menu.editor') })).toHaveCount(0);
});
