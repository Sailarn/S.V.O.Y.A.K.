import { describe, expect, it } from 'vitest';
import { cropInside } from '@/lib/picture.ts';

const PHOTO = { width: 400, height: 300 };

describe('cropInside', () => {
  it('keeps an area already inside the photo as it is', () => {
    expect(cropInside({ x: 10, y: 20, width: 100, height: 100 }, PHOTO)).toEqual({
      x: 10,
      y: 20,
      width: 100,
      height: 100,
    });
  });

  it('pulls an area that spills over an edge back inside', () => {
    expect(cropInside({ x: -5, y: 250, width: 100, height: 100 }, PHOTO)).toEqual({
      x: 0,
      y: 200,
      width: 100,
      height: 100,
    });
  });

  it('shrinks an area larger than the photo to the largest square that fits', () => {
    expect(cropInside({ x: 0, y: 0, width: 500, height: 500 }, PHOTO)).toEqual({
      x: 0,
      y: 0,
      width: 300,
      height: 300,
    });
  });
});
