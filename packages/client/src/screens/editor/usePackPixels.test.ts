import { describe, expect, it } from 'vitest';
import { withPixels } from '@/screens/editor/usePackPixels';

describe('withPixels', () => {
  it('gives a file the pixels read for its path and size, and leaves the rest as they are', () => {
    const files = [
      { path: 'Video/a.mp4', size: 10 },
      { path: 'Images/b.png', size: 20 },
      { path: 'Images/c.png', size: 30 },
    ];
    const pixels = new Map([
      ['Video/a.mp4|10', { width: 3840, height: 2160 }],
      ['Images/b.png|99', { width: 10, height: 10 }],
      ['Images/c.png|30', null],
    ]);

    expect(withPixels(files, pixels)).toEqual([
      { path: 'Video/a.mp4', size: 10, pixels: { width: 3840, height: 2160 } },
      { path: 'Images/b.png', size: 20 },
      { path: 'Images/c.png', size: 30 },
    ]);
  });
});
