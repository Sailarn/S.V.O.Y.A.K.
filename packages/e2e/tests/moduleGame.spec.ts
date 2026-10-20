import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { t } from '../support/i18n.ts';
import { cell, expectScore, next, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

const EXAMPLE = fileURLToPath(new URL('../fixtures/example-module', import.meta.url));
const REF = 'closest-number@1.0.0';

/** A pack whose first cell the closest-number module plays, the module's files beside it —
 *  a `.svo`, as the editor saves one. */
function modulePack(): string {
  const build = mkdtempSync(join(tmpdir(), 'svoyak-module-pack-'));
  writeFileSync(
    join(build, 'content.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<package name="Модулі" version="5" xmlns="https://github.com/VladimirKhil/SI/blob/master/assets/siq_5.xsd" xmlns:svoyak="https://github.com/Sailarn/S.V.O.Y.A.K.">
  <rounds>
    <round name="Перший">
      <themes>
        <theme name="Числа">
          <questions>
            <question price="100" svoyak:module="${REF}"><svoyak:content>{"question":"Висота Говерли, м?","number":2061}</svoyak:content><svoyak:settings>{"seconds":60}</svoyak:settings></question>
            <question price="200"><params><param name="question" type="content"><item>Скільки буде 3 + 3?</item></param></params><right><answer>6</answer></right></question>
          </questions>
        </theme>
      </themes>
    </round>
  </rounds>
</package>`,
  );
  const folder = join(build, 'modules', REF);
  mkdirSync(folder, { recursive: true });
  cpSync(EXAMPLE, folder, { recursive: true });
  execFileSync('zip', ['-q', '-r', 'modules.svo', 'content.xml', 'modules'], { cwd: build });
  return join(build, 'modules.svo');
}

test('a module cell plays in a real game: named on its card, its stage on every screen, the points the host accepts', async ({
  browser,
}) => {
  const { host, oksana, petro, tv } = await seatTable(browser, modulePack());

  await cell(oksana.page, 'Числа', 100).click();
  await expect(tv.page.getByText('Найближче число')).toBeVisible();
  await next(host);

  // The stage is the module's, on the TV as on every screen; the answer field is the game's.
  const stage = tv.page.frameLocator(`iframe[title="${REF}"]`);
  await expect(stage.getByText('Висота Говерли, м?')).toBeVisible();
  await oksana.page.getByLabel(t('board.write.label')).fill('2000');
  await oksana.page.getByRole('button', { name: t('board.write.send') }).click();
  await petro.page.getByLabel(t('board.write.label')).fill('1500');
  await petro.page.getByRole('button', { name: t('board.write.send') }).click();

  // Both guessed: the module finishes and proposes; the points move once the host accepts.
  await expect(stage.getByText('2061')).toBeVisible();
  await expect(host.page.getByText(t('module.proposal'))).toBeVisible();
  await expectScore(tv.page, 'Оксана', 0);
  await host.page.getByRole('button', { name: t('module.accept') }).click();

  await expectScore(tv.page, 'Оксана', 100);
  await expectScore(tv.page, 'Петро', 0);
  await next(host);
  await expect(cell(tv.page, 'Числа', 100)).toHaveCount(0);
});
