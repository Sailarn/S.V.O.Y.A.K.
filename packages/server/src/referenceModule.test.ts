import { readFileSync } from 'node:fs';
import { checkManifest } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';

describe('the reference module', () => {
  it("passes the manifest's own checks: Самий Умний is written the way the spec says", () => {
    const text = readFileSync(
      new URL('../../../modules/speed-round/module.json', import.meta.url),
      'utf8',
    );

    expect(checkManifest(text)).toMatchObject({ ok: true, manifest: { id: 'speed-round' } });
  });
});
