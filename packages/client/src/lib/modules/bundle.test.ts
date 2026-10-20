import { strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readBundle } from '@/lib/modules/bundle';

const MANIFEST = {
  id: 'speed-round',
  version: '1.0.0',
  api: 1,
  name: { uk: 'Самий Умний', ru: 'Самый Умный', en: 'The Smartest' },
  players: { min: 1 },
  content: { type: 'object' },
  settings: { type: 'object' },
  limits: { maxScore: 60 },
  assets: [{ name: 'intro', file: 'assets/intro.png', type: 'image' }],
};

function files(entries: Record<string, string>): Map<string, Uint8Array> {
  return new Map(Object.entries(entries).map(([path, text]) => [path, strToU8(text)]));
}

const GOOD = {
  'speed-round/module.json': JSON.stringify(MANIFEST),
  'speed-round/index.html': '<script src="play.js"></script>',
  'speed-round/play.js': 'svoyak.ready()',
  'speed-round/assets/intro.png': 'png',
};

describe('readBundle', () => {
  it('reads a module from its folder: its manifest, page, code and assets', () => {
    const read = readBundle(files(GOOD));

    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.bundle.code).toEqual({ 'play.js': 'svoyak.ready()' });
    expect(read.bundle.assets.intro).toMatch(/^data:image\/png;base64,/);
  });

  it('says what is missing: the manifest, the page, a script, an asset', () => {
    const read = readBundle(
      files({ 'm/index.html': '<script src="game.js"></script>', 'm/x.txt': '' }),
    );

    expect(read).toEqual({
      ok: false,
      problems: ['There is no module.json at the top of the module. Add one, as the spec shows.'],
    });

    const partial = readBundle(
      files({ ...GOOD, 'speed-round/index.html': '<script src="game.js"></script>' }),
    );
    expect(!partial.ok && partial.problems[0]).toContain('"game.js", which is not in the module');
  });

  it('turns away a page that loads anything from outside the module', () => {
    const read = readBundle(
      files({
        ...GOOD,
        'speed-round/index.html': '<script src="https://cdn.example/x.js"></script>',
      }),
    );

    expect(!read.ok && read.problems[0]).toContain('from outside the module');
  });
});
