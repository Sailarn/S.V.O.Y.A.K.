import { readFileSync } from 'node:fs';
import { checkManifest } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';

const MODULES = ['speed-round', 'closest-number', 'reveal'];

describe('the reference modules', () => {
  it.each(MODULES)("%s passes the manifest's own checks", (id) => {
    const text = readFileSync(
      new URL(`../../../modules/${id}/module.json`, import.meta.url),
      'utf8',
    );

    expect(checkManifest(text)).toMatchObject({ ok: true, manifest: { id } });
  });
});
