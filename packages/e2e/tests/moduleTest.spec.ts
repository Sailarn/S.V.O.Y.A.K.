import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { t } from '../support/i18n.ts';
import { person } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

/** Looks through another copy's eyes: the test table's role switcher. */
const lookAs = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click();

const CONTROLS = fileURLToPath(new URL('../fixtures/controls-module', import.meta.url));

test("a module paints the stage and the game's own controls run it: the buzzer, a lockout, the answer field, the verdict, the proposal", async ({
  browser,
}) => {
  const { page } = await person(browser, 'Автор', 'desktop');
  await page.goto('/editor/module-test');
  await page.getByLabel(t('moduleTest.folder')).setInputFiles(CONTROLS);
  await expect(
    page.getByText(t('moduleTest.ready', { name: 'Перевірка керування', version: '1.0.0' })),
  ).toBeVisible();
  await page.getByRole('button', { name: t('moduleTest.run') }).click();
  const host = page.frameLocator(`iframe[title="${t('moduleTest.host')}"]`);
  const tv = page.frameLocator(`iframe[title="${t('moduleTest.tv')}"]`);
  const buzzer = page.getByRole('button', { name: t('board.buzz.armed') });

  // The example fills the content; the host's «Далі» opens the buzzer.
  await expect(host.getByText('Столиця Португалії?')).toBeVisible();
  await page.getByRole('button', { name: t('board.next') }).click();

  // Оксана wins the buzzer and types; the host sees what she typed and the answer to go by —
  // the answer in the host's panel only, never on a stage.
  await lookAs(page, 'Оксана');
  await buzzer.click();
  await page.getByLabel(t('board.write.label')).fill('Порту');
  await page.getByRole('button', { name: t('board.write.send') }).click();
  await lookAs(page, t('moduleTest.host'));
  await expect(page.locator('aside').getByText('«Порту»')).toBeVisible();
  await expect(page.locator('aside').getByText('Лісабон')).toBeVisible();
  await page.getByRole('button', { name: t('board.judge.reject'), exact: true }).click();

  // Locked out, Оксана has no buzzer; Петро takes it and passes; nobody is left.
  await lookAs(page, 'Оксана');
  await expect(buzzer).toHaveCount(0);
  await lookAs(page, 'Петро');
  await buzzer.click();
  await page.getByRole('button', { name: t('board.buzz.pass'), exact: true }).click();
  await lookAs(page, t('moduleTest.tv'));
  await expect(tv.getByText('nobody')).toBeVisible();
  await expect(tv.getByText('Лісабон')).toHaveCount(0);
});

test("the host gives a module's verdict at half, and accepts its proposal: only then the seats' points move", async ({
  browser,
}) => {
  const { page } = await person(browser, 'Автор', 'desktop');
  await page.goto('/editor/module-test');
  await page.getByLabel(t('moduleTest.folder')).setInputFiles(CONTROLS);
  await page.getByRole('button', { name: t('moduleTest.run') }).click();
  await page.getByRole('button', { name: t('board.next') }).click();
  await lookAs(page, 'Петро');
  await page.getByRole('button', { name: t('board.buzz.armed') }).click();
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
  const { page } = await person(browser, 'Автор', 'desktop');
  await page.goto('/editor/module-test');
  await page.getByLabel(t('moduleTest.folder')).setInputFiles(EXAMPLE);
  await page.getByRole('button', { name: t('moduleTest.run') }).click();

  for (const [name, guess] of [
    ['Оксана', '2000'],
    ['Петро', '1500'],
  ] as const) {
    await lookAs(page, name);
    await page.getByLabel(t('board.write.label')).fill(guess);
    await page.getByRole('button', { name: t('board.write.send') }).click();
  }

  await expect(
    page.getByText(t('moduleTest.result', { summary: 'Closest: 61', scores: 'Оксана +100' })),
  ).toBeVisible();
});

const BROKEN = fileURLToPath(new URL('../fixtures/broken-module', import.meta.url));

test('a module whose code throws: the author is told which file and line, ready to take to the chat', async ({
  browser,
}) => {
  const { page } = await person(browser, 'Автор', 'desktop');
  await page.goto('/editor/module-test');
  await page.getByLabel(t('moduleTest.folder')).setInputFiles(BROKEN);
  await page.getByRole('button', { name: t('moduleTest.run') }).click();

  await expect(page.getByText(/play\.js, line 6, threw/).first()).toBeVisible();
});
