import { readFileSync } from 'node:fs';
import { checkManifest } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';

/** The modules the game's own tests play — the prompt's example and the controls check. The
 *  catalogue lives in repositories of its own (D-156). */
const FIXTURES = [
  ['example-module', 'closest-number'],
  ['controls-module', 'controls-test'],
  ['clips-module', 'two-clips'],
] as const;

describe("the game's fixture modules", () => {
  it.each(FIXTURES)("%s passes the manifest's own checks", (folder, id) => {
    const text = readFileSync(
      new URL(`../../e2e/fixtures/${folder}/module.json`, import.meta.url),
      'utf8',
    );

    expect(checkManifest(text)).toMatchObject({ ok: true, manifest: { id } });
  });
});
