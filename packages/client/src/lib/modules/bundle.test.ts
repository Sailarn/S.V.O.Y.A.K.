import { strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { droppedFiles, readBundle } from '@/lib/modules/bundle';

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

  it('takes the screenshot at its top as how it looks, and goes without one', () => {
    const shown = readBundle(files({ ...GOOD, 'speed-round/screenshot.png': 'png' }));
    const plain = readBundle(files(GOOD));

    expect(shown.ok && shown.bundle.screenshot).toMatch(/^data:image\/png;base64,/);
    expect(plain.ok && plain.bundle).not.toHaveProperty('screenshot');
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

  it("leaves out hidden files: a module's folder that is its own git repository reads the same", () => {
    const read = readBundle(
      files({
        ...GOOD,
        'speed-round/.git/objects/pack/huge': 'x'.repeat(11 * 1024 * 1024),
        'speed-round/.DS_Store': '',
      }),
    );

    expect(read.ok).toBe(true);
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

/** A dragged file or folder as the browser hands it over, from paths and their text. */
function entry(path: string, children: FileSystemEntry[] | string): FileSystemEntry {
  const name = path.split('/').pop() ?? path;
  if (typeof children === 'string') {
    const file = new File([children], name);
    return {
      isFile: true,
      isDirectory: false,
      name,
      fullPath: `/${path}`,
      file: (resolve: (file: File) => void) => resolve(file),
    } as unknown as FileSystemEntry;
  }
  // A folder reads out in batches, then an empty one.
  const batches = [children, []];
  return {
    isFile: false,
    isDirectory: true,
    name,
    fullPath: `/${path}`,
    createReader: () => ({
      readEntries: (resolve: (entries: FileSystemEntry[]) => void) =>
        resolve(batches.shift() ?? []),
    }),
  } as unknown as FileSystemEntry;
}

describe('droppedFiles', () => {
  it('reads a dragged folder through, nested folders included, by path', async () => {
    const folder = entry('speed-round', [
      entry('speed-round/module.json', JSON.stringify(MANIFEST)),
      entry('speed-round/index.html', '<script src="play.js"></script>'),
      entry('speed-round/play.js', 'svoyak.ready()'),
      entry('speed-round/assets', [entry('speed-round/assets/intro.png', 'png')]),
    ]);

    const read = readBundle(await droppedFiles([folder]));

    expect(read.ok).toBe(true);
  });
});
