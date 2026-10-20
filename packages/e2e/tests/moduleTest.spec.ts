import { fileURLToPath } from 'node:url';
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

test('Самий Умний plays in the module test, every role in its own sandboxed frame, and proposes its score', async ({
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
  const oksana = page.frameLocator('iframe[title="Оксана"]');
  const tv = page.frameLocator(`iframe[title="${t('moduleTest.tv')}"]`);
  await host.getByRole('button', { name: 'Почати' }).click();

  // The answer is on the host's screen only; the question on everyone's.
  await expect(host.getByText('Лісабон')).toBeVisible();
  await expect(tv.getByText('Столиця Португалії?')).toBeVisible();
  await expect(tv.getByText('Лісабон')).toHaveCount(0);
  await host.getByRole('button', { name: '✓' }).click();
  await oksana.getByRole('button', { name: 'Пас' }).click();

  await expect(
    page.getByText(t('moduleTest.result', { summary: 'Оксана: 1 / 2', scores: 'Оксана +100' })),
  ).toBeVisible();
  await expect(tv.getByText('Оксана: 1 з 2 · +100')).toBeVisible();
});

const CLOSEST = fileURLToPath(new URL('../../../modules/closest-number', import.meta.url));

test("the prompt's own example, closest number, plays: everyone guesses, the closest takes the price", async ({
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
    const frame = page.frameLocator(`iframe[title="${name}"]`);
    await frame.locator('input').fill(guess);
    await frame.getByRole('button', { name: 'Send' }).click();
  }

  await expect(
    page.getByText(t('moduleTest.result', { summary: 'Closest: 61', scores: 'Оксана +100' })),
  ).toBeVisible();
});

const REVEAL = fileURLToPath(new URL('../../../modules/reveal', import.meta.url));

test('a picture in stages: the buzzer, a wrong answer locking one player out, the buzzer reopened for the rest', async ({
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
  const host = page.frameLocator(`iframe[title="${t('moduleTest.host')}"]`);
  const oksana = page.frameLocator('iframe[title="Оксана"]');
  const petro = page.frameLocator('iframe[title="Петро"]');

  await oksana.getByRole('button', { name: 'Знаю!' }).click();
  await expect(host.getByText('Відповідає Оксана')).toBeVisible();
  await host.getByRole('button', { name: '✗' }).click();
  await expect(oksana.getByRole('button', { name: 'Знаю!' })).toHaveCount(0);
  await petro.getByRole('button', { name: 'Знаю!' }).click();
  await host.getByRole('button', { name: '✓' }).click();

  await expect(
    page.getByText(t('moduleTest.result', { summary: 'Петро +100', scores: 'Петро +100' })),
  ).toBeVisible();
});
