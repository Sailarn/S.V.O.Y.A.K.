import { describe, expect, it } from 'vitest';
import { LOUPE_SIZE, LOUPE_ZOOM, loupeBackground, loupePlace } from '@/screens/game/loupeLayout';

describe('loupeBackground', () => {
  it('puts the spot under the finger in the loupe’s centre', () => {
    const box = { width: 300, height: 200 };

    const layer = loupeBackground({ x: 0.5, y: 0.25 }, box);

    expect(layer.size).toBe(`${300 * LOUPE_ZOOM}px ${200 * LOUPE_ZOOM}px`);
    expect(layer.position).toBe(
      `${LOUPE_SIZE / 2 - 0.5 * 300 * LOUPE_ZOOM}px ${LOUPE_SIZE / 2 - 0.25 * 200 * LOUPE_ZOOM}px`,
    );
  });
});

describe('loupePlace', () => {
  const screen = { width: 390, height: 844 };

  it('sits above the finger', () => {
    const place = loupePlace({ x: 200, y: 500 }, screen);

    expect(place.top + LOUPE_SIZE).toBeLessThan(500);
  });

  it('drops below the finger at the top of the screen', () => {
    const place = loupePlace({ x: 200, y: 40 }, screen);

    expect(place.top).toBeGreaterThan(40);
  });

  it('stays inside the screen at its side', () => {
    const place = loupePlace({ x: 385, y: 500 }, screen);

    expect(place.left + LOUPE_SIZE).toBeLessThanOrEqual(screen.width);
  });
});
