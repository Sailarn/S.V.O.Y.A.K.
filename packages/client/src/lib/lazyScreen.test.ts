import { describe, expect, it, vi } from 'vitest';
import { lazyScreen } from '@/lib/lazyScreen';

const Part = () => null;

describe('lazyScreen', () => {
  it('loads a part once, however often it is preloaded', async () => {
    const load = vi.fn(() => Promise.resolve(Part));
    const screen = lazyScreen(load);

    screen.preload();
    screen.preload();
    await Promise.resolve();

    expect(load).toHaveBeenCalledTimes(1);
  });

  it('tries again after a preload that failed', async () => {
    const load = vi
      .fn<() => Promise<typeof Part>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(Part);
    const screen = lazyScreen(load);

    screen.preload();
    await new Promise((resolve) => setTimeout(resolve));
    screen.preload();

    expect(load).toHaveBeenCalledTimes(2);
  });
});
