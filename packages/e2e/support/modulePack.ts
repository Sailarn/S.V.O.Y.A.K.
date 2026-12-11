import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** A module of `fixtures/` for the first cell of a pack: its folder, its `ref`, and the
 *  cell's content and settings. */
export interface CellModule {
  fixture: string;
  ref: string;
  content: object;
  settings: object;
}

/** A pack whose first cell the module plays — «Numbers» for 100 — then an ordinary question,
 *  the module's files beside it: a `.svo`, as the editor saves one. */
export function modulePack(module: CellModule): string {
  const build = mkdtempSync(join(tmpdir(), 'svoyak-module-pack-'));
  const content = JSON.stringify(module.content);
  const settings = JSON.stringify(module.settings);
  writeFileSync(
    join(build, 'content.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<package name="Modules" version="5" xmlns="https://github.com/VladimirKhil/SI/blob/master/assets/siq_5.xsd" xmlns:svoyak="https://github.com/Sailarn/S.V.O.Y.A.K.">
  <rounds>
    <round name="First">
      <themes>
        <theme name="Numbers">
          <questions>
            <question price="100" svoyak:module="${module.ref}"><svoyak:content>${content}</svoyak:content><svoyak:settings>${settings}</svoyak:settings></question>
            <question price="200"><params><param name="question" type="content"><item>What is 3 + 3?</item></param></params><right><answer>6</answer></right></question>
          </questions>
        </theme>
      </themes>
    </round>
  </rounds>
</package>`,
  );
  const folder = join(build, 'modules', module.ref);
  mkdirSync(folder, { recursive: true });
  cpSync(fileURLToPath(new URL(`../fixtures/${module.fixture}`, import.meta.url)), folder, {
    recursive: true,
  });
  execFileSync('zip', ['-q', '-r', 'modules.svo', 'content.xml', 'modules'], { cwd: build });
  return join(build, 'modules.svo');
}

/** The closest-number example: everyone guesses the height of Hoverla. */
export const CLOSEST_NUMBER: CellModule = {
  fixture: 'example-module',
  ref: 'closest-number@1.0.0',
  content: { question: 'The height of Hoverla, m?', number: 2061 },
  settings: { seconds: 60 },
};
