import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { t } from '../support/i18n.ts';
import { hold, person } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

/** Looks through another copy's eyes: the test table's role switcher. */
const lookAs = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click();

/** The bench's two players, named by their seats. */
const PLAYER_1 = t('moduleTest.player', { seat: 1 });
const PLAYER_2 = t('moduleTest.player', { seat: 2 });

const CONTROLS = fileURLToPath(new URL('../fixtures/controls-module', import.meta.url));

test("a module paints the stage and the game's own controls run it: the buzzer, a lockout, the answer field, the verdict, the proposal", async ({
  browser,
}) => {
  const { page } = await person(browser, 'Author', 'desktop');
  await page.goto('/editor/module-test');
  await page.getByLabel(t('moduleTest.folder')).setInputFiles(CONTROLS);
  await expect(
    page.getByText(t('moduleTest.ready', { name: 'Controls check', version: '1.0.0' })),
  ).toBeVisible();
  await page.getByRole('button', { name: t('moduleTest.run') }).click();
  const host = page.frameLocator(`iframe[title="${t('moduleTest.host')}"]`);
  const watcher = page.frameLocator(`iframe[title="${t('moduleTest.watcher')}"]`);
  const buzzer = page.getByRole('button', { name: t('board.buzz.armed'), exact: true });

  // The example fills the content; the host's «Next» opens the buzzer.
  await expect(host.getByText('The capital of Portugal?')).toBeVisible();
  await page.getByRole('button', { name: t('board.next'), exact: true }).click();

  // Player 1 wins the buzzer and types; the host sees what they typed and the answer to go by -
  // the answer in the host's panel only, never on a stage.
  await lookAs(page, PLAYER_1);
  await buzzer.click();
  await page.getByLabel(t('board.write.label'), { exact: true }).fill('Porto');
  await page.getByRole('button', { name: t('board.write.send') }).click();
  await lookAs(page, t('moduleTest.host'));
  await expect(page.locator('aside').getByText('«Porto»')).toBeVisible();
  await expect(page.locator('aside').getByText('Lisbon')).toBeVisible();
  await page.getByRole('button', { name: t('board.judge.reject'), exact: true }).click();

  // Locked out, player 1 has no buzzer; player 2 takes it and passes; nobody is left.
  await lookAs(page, PLAYER_1);
  await expect(buzzer).toHaveCount(0);
  await lookAs(page, PLAYER_2);
  await buzzer.click();
  await page.getByRole('button', { name: t('board.buzz.pass'), exact: true }).click();
  await lookAs(page, t('moduleTest.watcher'));
  await expect(watcher.getByText('nobody')).toBeVisible();
  await expect(watcher.getByText('Lisbon')).toHaveCount(0);
});

test('a module that offers «Pass the whole question» gets the buzzer on top and both passes under it', async ({
  browser,
}) => {
  const { page } = await person(browser, 'Author', 'desktop');
  await page.goto('/editor/module-test');
  await page.getByLabel(t('moduleTest.folder')).setInputFiles(CONTROLS);
  await page.getByRole('button', { name: t('moduleTest.run') }).click();
  const watcher = page.frameLocator(`iframe[title="${t('moduleTest.watcher')}"]`);
  const buzzer = page.getByRole('button', { name: t('board.buzz.armed'), exact: true });
  const pass = page.getByRole('button', { name: t('board.buzz.pass'), exact: true });
  const passAll = page.getByRole('button', { name: t('module.passAll'), exact: true });
  await page.getByRole('button', { name: t('board.next'), exact: true }).click();

  await lookAs(page, PLAYER_1);
  await buzzer.click();
  // Answering now, the buzzer waits; it stays where it was, on top.
  await expect(pass).toBeEnabled();
  await expect(passAll).toBeEnabled();
  const top = await page
    .getByRole('button', { name: t('board.buzz.locked'), exact: true })
    .boundingBox();
  const [passBox, passAllBox] = [await pass.boundingBox(), await passAll.boundingBox()];
  expect(passBox?.y).toBe(passAllBox?.y);
  expect(top?.y ?? 0).toBeLessThan(passBox?.y ?? 0);
  await hold(passAll);

  // Out of the question, losing nothing; the other player passes on the step, and nobody is left.
  await expect(buzzer).toHaveCount(0);
  await expect(page.getByRole('button', { name: t('board.buzz.passed') })).toBeVisible();
  await lookAs(page, PLAYER_2);
  await buzzer.click();
  await pass.click();
  await lookAs(page, t('moduleTest.watcher'));
  await expect(watcher.getByText('nobody')).toBeVisible();
});

test("the host gives a module's verdict at half, and accepts its proposal: only then the seats' points move", async ({
  browser,
}) => {
  const { page } = await person(browser, 'Author', 'desktop');
  await page.goto('/editor/module-test');
  await page.getByLabel(t('moduleTest.folder')).setInputFiles(CONTROLS);
  await page.getByRole('button', { name: t('moduleTest.run') }).click();
  await page.getByRole('button', { name: t('board.next'), exact: true }).click();
  await lookAs(page, PLAYER_2);
  await page.getByRole('button', { name: t('board.buzz.armed'), exact: true }).click();
  await lookAs(page, t('moduleTest.host'));
  await page.getByRole('button', { name: '0.5×' }).click();
  await page.getByRole('button', { name: t('board.judge.accept'), exact: true }).click();

  // Half an answer, half the price: the multiplier reached the module.
  await expect(page.locator('aside').getByText(t('module.proposal'))).toBeVisible();
  await expect(page.locator('aside').getByText('+50')).toBeVisible();
  await page.getByRole('button', { name: t('module.accept') }).click();
  await expect(page.getByText(t('module.accepted'))).toBeVisible();
});

const EXAMPLE = fileURLToPath(new URL('../fixtures/example-module', import.meta.url));

test("the prompt's own example, closest number, plays: everyone guesses in the game's answer field, the closest takes the price", async ({
  browser,
}) => {
  const { page } = await person(browser, 'Author', 'desktop');
  await page.goto('/editor/module-test');
  await page.getByLabel(t('moduleTest.folder')).setInputFiles(EXAMPLE);
  await page.getByRole('button', { name: t('moduleTest.run') }).click();

  for (const [name, guess] of [
    [PLAYER_1, '2000'],
    [PLAYER_2, '1500'],
  ] as const) {
    await lookAs(page, name);
    await page.getByLabel(t('board.write.label'), { exact: true }).fill(guess);
    await page.getByRole('button', { name: t('board.write.send') }).click();
  }

  await expect(
    page.getByText(t('moduleTest.result', { summary: 'Closest: 61', scores: `${PLAYER_1} +100` })),
  ).toBeVisible();
});

const BROKEN = fileURLToPath(new URL('../fixtures/broken-module', import.meta.url));

test('a module whose code throws: the author is told which file and line, ready to take to the chat', async ({
  browser,
}) => {
  const { page } = await person(browser, 'Author', 'desktop');
  await page.goto('/editor/module-test');
  await page.getByLabel(t('moduleTest.folder')).setInputFiles(BROKEN);
  await page.getByRole('button', { name: t('moduleTest.run') }).click();

  await expect(page.getByText(/play\.js, line 6, threw/).first()).toBeVisible();
});

const CLIPS = fileURLToPath(new URL('../fixtures/clips-module', import.meta.url));

test('a sound turned on in one clip stays on in the next, outside any game: the regression check for the preview that muted every step', async ({
  browser,
}) => {
  const { page } = await person(browser, 'Author', 'desktop');
  // The browser's last choice was "muted".
  await page.addInitScript(() =>
    window.localStorage.setItem('svoyak.mediaSound', JSON.stringify({ volume: 100, muted: true })),
  );
  await page.goto('/editor/module-test');
  await page.getByLabel(t('moduleTest.folder')).setInputFiles(CLIPS);
  await page.getByRole('button', { name: t('moduleTest.run') }).click();
  const volume = page.getByRole('button', { name: t('board.media.volume') });
  await volume.click();
  await page.getByRole('button', { name: t('board.media.unmute'), exact: true }).click();
  await expect(
    page.getByRole('button', { name: t('board.media.mute'), exact: true }),
  ).toBeVisible();

  // The first clip ends, the player goes, and the second clip brings a new one.
  await expect(volume).toBeHidden();
  await volume.click();

  await expect(
    page.getByRole('button', { name: t('board.media.mute'), exact: true }),
  ).toBeVisible();
});
