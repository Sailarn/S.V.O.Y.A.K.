import { describe, expect, it } from 'vitest';
import { pictureFormat, sidesToTry } from '@/lib/editor/shrinkPicture';

describe('pictureFormat', () => {
  it('keeps a see-through PNG a PNG, and makes an opaque one a JPEG', () => {
    expect(pictureFormat('Images/logo.png', true)).toEqual({ type: 'image/png', extension: 'png' });
    expect(pictureFormat('Images/shot.PNG', false)).toEqual({
      type: 'image/jpeg',
      extension: 'jpg',
    });
  });

  it('keeps a JPEG or a WebP in its own format, under its own extension', () => {
    expect(pictureFormat('Images/a.jpeg', false)).toEqual({
      type: 'image/jpeg',
      extension: 'jpeg',
    });
    expect(pictureFormat('Images/a.jpg', false)).toEqual({ type: 'image/jpeg', extension: 'jpg' });
    expect(pictureFormat('Images/a.webp', true)).toEqual({ type: 'image/webp', extension: 'webp' });
  });
});

describe('sidesToTry', () => {
  it('starts at the picture’s own size, then steps down, never up', () => {
    expect(sidesToTry(2128)).toEqual([2128, 1920, 1600, 1280]);
    expect(sidesToTry(1500)).toEqual([1500, 1280]);
  });

  it('starts a picture larger than the cap at the cap', () => {
    expect(sidesToTry(6000)).toEqual([2560, 1920, 1600, 1280]);
  });
});
