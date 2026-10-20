import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { t } from '../support/i18n.ts';
import { person } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

const SPEED_ROUND = fileURLToPath(new URL('../../../modules/speed-round', import.meta.url));

const CONTENT = JSON.stringify({
  questions: [
    { text: 'Столиця Португалії?', answer: 'Лісабон' },
    { text: 'Скільки буде 2 + 2?', answer: '4' },
  ],
});

/** Looks through another copy's eyes: the test table's role switcher. */
const lookAs = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click();

test("Самий Умний plays in the module test as one game screen: the module paints the stage, the game's own controls run it", async ({
  browser,
}) => {
  const { page } = await person(browser, 'Автор', 'desktop');
  await page.goto('/editor/module-test');

  await page.getByLabel(t('moduleTest.folder')).setInputFiles(SPEED_ROUND);
  await expect(
    page.getByText(t('moduleTest.ready', { name: 'Самий Умний', version: '0.1.0' })),
  ).toBeVisible();
  await page.getByLabel(t('moduleTest.content')).fill(CONTENT);
  await page.getByRole('button', { name: t('moduleTest.run') }).click();

  const host = page.frameLocator(`iframe[title="${t('moduleTest.host')}"]`);
  const tv = page.frameLocator(`iframe[title="${t('moduleTest.tv')}"]`);
  await expect(host.getByText('Самий Умний')).toBeVisible();
  await page.getByRole('button', { name: t('board.next') }).click();

  // The answer is in the host's panel only, as any question's is; the question on everyone's.
  await expect(host.getByText('Столиця Португалії?')).toBeVisible();
  await expect(page.locator('aside').getByText('Лісабон')).toBeVisible();
  await lookAs(page, t('moduleTest.tv'));
  await expect(tv.getByText('Столиця Португалії?')).toBeVisible();
  await expect(tv.getByText('Лісабон')).toHaveCount(0);
  // The TV has no controls at all.
  await expect(
    page.getByRole('button', { name: t('board.judge.accept'), exact: true }),
  ).toHaveCount(0);

  await lookAs(page, t('moduleTest.host'));
  await page.getByRole('button', { name: t('board.judge.accept'), exact: true }).click();
  await lookAs(page, 'Оксана');
  await page.getByRole('button', { name: t('board.buzz.pass'), exact: true }).click();

  await expect(
    page.getByText(t('moduleTest.result', { summary: 'Оксана: 1 / 2', scores: 'Оксана +100' })),
  ).toBeVisible();
  await lookAs(page, t('moduleTest.host'));
  await page.getByRole('button', { name: t('module.accept') }).click();
  await expect(page.getByText(t('module.accepted'))).toBeVisible();
  await lookAs(page, t('moduleTest.tv'));
  await expect(tv.getByText('Оксана: 1 з 2 · +100')).toBeVisible();
});

const CLOSEST = fileURLToPath(new URL('../../../modules/closest-number', import.meta.url));

test("the prompt's own example, closest number, plays: everyone guesses in the game's answer field, the closest takes the price", async ({
  browser,
}) => {
  const { page } = await person(browser, 'Автор', 'desktop');
  await page.goto('/editor/module-test');
  await page.getByLabel(t('moduleTest.folder')).setInputFiles(CLOSEST);
  await page
    .getByLabel(t('moduleTest.content'))
    .fill(JSON.stringify({ question: 'Висота Говерли, м?', number: 2061 }));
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

const REVEAL = fileURLToPath(new URL('../../../modules/reveal', import.meta.url));

test("a picture in stages: the game's buzzer, a wrong answer locking one player out, the buzzer reopened for the rest", async ({
  browser,
}) => {
  const { page } = await person(browser, 'Автор', 'desktop');
  await page.goto('/editor/module-test');
  await page.getByLabel(t('moduleTest.folder')).setInputFiles(REVEAL);
  await page.getByLabel(t('moduleTest.content')).fill(JSON.stringify({ answer: 'Говерла' }));
  await page
    .getByLabel(t('moduleTest.settings'))
    .fill(JSON.stringify({ stages: 4, stageSeconds: 20 }));
  await page.getByRole('button', { name: t('moduleTest.run') }).click();
  const buzzer = page.getByRole('button', { name: t('board.buzz.armed') });

  await lookAs(page, 'Оксана');
  await buzzer.click();
  await lookAs(page, t('moduleTest.host'));
  await page.getByRole('button', { name: t('board.judge.reject'), exact: true }).click();
  await lookAs(page, 'Оксана');
  await expect(buzzer).toHaveCount(0);
  await lookAs(page, 'Петро');
  await buzzer.click();
  await lookAs(page, t('moduleTest.host'));
  await page.getByRole('button', { name: t('board.judge.accept'), exact: true }).click();

  await expect(
    page.getByText(t('moduleTest.result', { summary: 'Петро +100', scores: 'Петро +100' })),
  ).toBeVisible();
});
