import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const PUBLIC = join(import.meta.dirname, '..', 'public');

interface Manifest {
  start_url: string;
  display: string;
  icons: { src: string; sizes: string; purpose: string }[];
}

/** A PNG's width and height, from its header. */
function pngSize(path: string): string {
  const header = readFileSync(path);
  return `${header.readUInt32BE(16)}x${header.readUInt32BE(20)}`;
}

describe('the web app manifest', () => {
  const manifest = JSON.parse(
    readFileSync(join(PUBLIC, 'manifest.webmanifest'), 'utf8'),
  ) as Manifest;

  it('opens the app full screen at its front door', () => {
    expect(manifest.start_url).toBe('/');
    expect(manifest.display).toBe('fullscreen');
  });

  it('names icons that exist, at the sizes it says, a maskable one among them', () => {
    for (const icon of manifest.icons) {
      expect(pngSize(join(PUBLIC, icon.src))).toBe(icon.sizes);
    }
    expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);
  });
});
