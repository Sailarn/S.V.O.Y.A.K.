import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { t } from '../support/i18n.ts';
import { type CellModule, modulePack } from '../support/modulePack.ts';
import { changeLine } from '../support/scoreLines.ts';
import { cell, expectScore, next, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

// The official modules, each from its own repository, played in a real game. They live beside
// this repository (`../svoyak-modules/svoyak-module-*`, or SVOYAK_MODULES_DIR); where they are
// not checked out, as in CI, these tests skip.
const MODULES = process.env.SVOYAK_MODULES_DIR
  ? process.env.SVOYAK_MODULES_DIR
  : fileURLToPath(new URL('../../../../svoyak-modules', import.meta.url));

/** An official module for the first cell, `content` its cell's content. */
function official(name: string, content: object): CellModule {
  const folder = `${MODULES}/svoyak-module-${name}`;
  const manifest = JSON.parse(readFileSync(`${folder}/module.json`, 'utf8'));
  return { folder, ref: `${manifest.id}@${manifest.version}`, content, settings: {} };
}

test.describe('an official module', () => {
  test.skip(!existsSync(MODULES), `the official modules are not checked out at ${MODULES}`);

  test('the template: the picker answers, and the host’s verdict scores it', async ({
    browser,
  }) => {
    const module = official('template', { question: 'The capital of Portugal?', answer: 'Lisbon' });
    const { desktopHost, desktopPlayer, desktopWatcher } = await seatTable(
      browser,
      modulePack(module),
    );
    await cell(desktopPlayer.page, 'Numbers', 100).click();
    await next(desktopHost);
    const stage = desktopWatcher.page.frameLocator(`iframe[title="${module.ref}"]`);
    await expect(stage.getByText('The capital of Portugal?')).toBeVisible();

    await desktopHost.page
      .getByRole('button', { name: new RegExp(`^${t('board.judge.accept')}`) })
      .click();

    // The module's result is a proposal; the points move once the host accepts it.
    await desktopHost.page.getByRole('button', { name: t('module.accept') }).click();
    await expectScore(desktopWatcher.page, 'DesktopPlayer', 100);
  });

  test('guess the song: the demo tune plays, a buzz on the first clip wins the whole price', async ({
    browser,
  }) => {
    const module = official('guess-song', { artist: 'Demo', title: 'Paper Satellites' });
    const { desktopHost, desktopPlayer, desktopWatcher } = await seatTable(
      browser,
      modulePack(module),
    );
    await cell(desktopPlayer.page, 'Numbers', 100).click();
    await next(desktopHost);
    const stage = desktopWatcher.page.frameLocator(`iframe[title="${module.ref}"]`);
    await expect(stage.getByText('GUESS THE SONG')).toBeVisible();
    const buzzer = desktopPlayer.page.getByRole('button', {
      name: t('board.buzz.armed'),
      exact: true,
    });

    await buzzer.click({ timeout: 15_000 });
    await desktopHost.page
      .getByRole('button', { name: new RegExp(`^${t('board.judge.accept')}`) })
      .click();

    // The module's result is a proposal; the points move once the host accepts it.
    await desktopHost.page.getByRole('button', { name: t('module.accept') }).click();
    await expectScore(desktopWatcher.page, 'DesktopPlayer', 100);

    // Its points change like any answer's: wrong, right for another number, and back.
    await desktopHost.page.getByRole('button', { name: t('chat.title') }).click();
    await changeLine(desktopHost.page, 'reject');
    await expectScore(desktopWatcher.page, 'DesktopPlayer', -100);
    await changeLine(desktopHost.page, 'accept', 70);
    await expectScore(desktopWatcher.page, 'DesktopPlayer', 70);
    await changeLine(desktopHost.page, 'accept');
    await expectScore(desktopWatcher.page, 'DesktopPlayer', 100);
  });

  test('@phone guess the song: a player passes on the whole song and is out of it, losing nothing; with everyone out, nobody got it', async ({
    browser,
  }) => {
    const module = official('guess-song', { artist: 'Demo', title: 'Paper Satellites' });
    const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = await seatTable(
      browser,
      modulePack(module),
    );
    await cell(desktopPlayer.page, 'Numbers', 100).click();
    await next(desktopHost);
    const stage = desktopWatcher.page.frameLocator(`iframe[title="${module.ref}"]`);
    await expect(stage.getByText('GUESS THE SONG')).toBeVisible();

    await phonePlayer.page.getByRole('button', { name: t('module.passAll'), exact: true }).click();
    await expect(stage.getByText('PASSED THE SONG')).toBeVisible();
    await expect(
      phonePlayer.page.getByRole('button', { name: t('module.passAll'), exact: true }),
    ).toBeDisabled();
    const passed = phonePlayer.page.getByRole('button', { name: t('board.buzz.passed') });
    await expect(passed).toBeVisible();
    await phonePlayer.page.reload();
    await expect(passed).toBeVisible();
    await desktopPlayer.page
      .getByRole('button', { name: t('module.passAll'), exact: true })
      .click();

    await expect(stage.getByText('Nobody got it')).toBeVisible();
    await desktopHost.page.getByRole('button', { name: t('module.accept') }).click();
    await expectScore(desktopWatcher.page, 'PhonePlayer', 0);
  });

  test('the smartest: its stage opens on every screen, the show’s name on it', async ({
    browser,
  }) => {
    const module = official('speed-round', {
      questions: [{ text: 'The capital of Portugal?', answer: 'Lisbon' }],
    });
    const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = await seatTable(
      browser,
      modulePack(module),
    );
    await cell(desktopPlayer.page, 'Numbers', 100).click();
    await next(desktopHost);

    for (const page of [
      desktopHost.page,
      desktopPlayer.page,
      phonePlayer.page,
      desktopWatcher.page,
    ]) {
      await expect(page.locator(`iframe[title="${module.ref}"]`)).toBeVisible();
    }
    await expect(
      desktopWatcher.page.frameLocator(`iframe[title="${module.ref}"]`).getByText('The Smartest'),
    ).toBeVisible();
  });
});
