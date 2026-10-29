import { readFileSync } from 'node:fs';
import { checkManifest } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';

const file = (name: string) =>
  readFileSync(
    new URL(`../../e2e/fixtures/example-module/${name}`, import.meta.url),
    'utf8',
  ).trim();
const prompt = readFileSync(
  new URL('../../client/src/lib/modules/modulePrompt.ts', import.meta.url),
  'utf8',
)
  .replaceAll('\\`', '`')
  .replaceAll('\\${', '${');

describe("the module prompt's example", () => {
  it('is the example fixture word for word, so what the chat learns is what e2e plays', () => {
    expect(prompt).toContain(file('play.js'));
    expect(prompt).toContain(file('index.html'));
  });

  it("passes the manifest's own checks", () => {
    expect(checkManifest(file('module.json'))).toMatchObject({ ok: true });
  });
});
