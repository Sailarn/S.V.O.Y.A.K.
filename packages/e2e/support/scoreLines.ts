import type { Page } from '@playwright/test';
import { t } from './i18n.ts';

/** The host opens the last line that moved a score, marks it, types other points over if any
 *  are given, and applies. */
export async function changeLine(
  page: Page,
  verdict: 'accept' | 'pass' | 'reject',
  points?: number,
): Promise<void> {
  await page
    .getByRole('button', { name: t('feed.info.open') })
    .last()
    .click();
  const card = page.getByRole('dialog');
  await card.getByRole('button', { name: t(`board.judge.${verdict}`), exact: true }).click();
  if (points !== undefined) {
    await card.getByLabel(t('feed.info.changePoints')).fill(String(points));
  }
  await card.getByRole('button', { name: t('feed.info.apply'), exact: true }).click();
}
