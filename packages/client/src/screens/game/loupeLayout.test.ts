import { describe, expect, it } from 'vitest';
import {
  LOUPE_SIZE,
  LOUPE_ZOOM,
  loupeBackground,
  loupePlace,
  loupeSide,
  loupeZoom,
} from '@/screens/game/loupeLayout';

const phone = { left: 0, top: 0, width: 390, height: 844, scale: 1 };

describe('loupeBackground', () => {
  it('puts the spot under the finger in the loupe’s centre', () => {
    const box = { width: 300, height: 200 };

    const layer = loupeBackground({ x: 0.5, y: 0.25 }, box, {
      side: LOUPE_SIZE,
      zoom: LOUPE_ZOOM,
    });

    expect(layer.size).toBe(`${300 * LOUPE_ZOOM}px ${200 * LOUPE_ZOOM}px`);
    expect(layer.position).toBe(
      `${LOUPE_SIZE / 2 - 0.5 * 300 * LOUPE_ZOOM}px ${LOUPE_SIZE / 2 - 0.25 * 200 * LOUPE_ZOOM}px`,
    );
  });
});

describe('loupeZoom', () => {
  it('magnifies 3× on an unzoomed page with a sharp picture', () => {
    expect(loupeZoom(1600, 360, 1)).toBe(LOUPE_ZOOM);
  });

  it('magnifies less on a zoomed page, stopping where the picture runs out of pixels', () => {
    expect(loupeZoom(1600, 400, 2)).toBe(2);
  });

  it('still magnifies a little past that', () => {
    expect(loupeZoom(1600, 400, 8)).toBe(1.25);
  });
});

describe('loupeSide', () => {
  it('shrinks on a zoomed page, so it looks the same size', () => {
    expect(loupeSide({ ...phone, scale: 2 })).toBe(LOUPE_SIZE / 2);
  });
});

describe('loupePlace', () => {
  it('sits above the finger', () => {
    const place = loupePlace({ x: 200, y: 500 }, phone);

    expect(place.top + LOUPE_SIZE).toBeLessThan(500);
  });

  it('drops below the finger at the top of the screen', () => {
    const place = loupePlace({ x: 200, y: 40 }, phone);

    expect(place.top).toBeGreaterThan(40);
  });

  it('stays inside the screen at its side', () => {
    const place = loupePlace({ x: 385, y: 500 }, phone);

    expect(place.left + LOUPE_SIZE).toBeLessThanOrEqual(phone.width);
  });

  it('stays inside the zoomed-in part of the page', () => {
    const area = { left: 100, top: 300, width: 195, height: 422, scale: 2 };

    const place = loupePlace({ x: 110, y: 310 }, area);

    expect(place.left).toBeGreaterThanOrEqual(area.left);
    expect(place.top).toBeGreaterThanOrEqual(area.top);
    expect(place.left + loupeSide(area)).toBeLessThanOrEqual(area.left + area.width);
  });
});
