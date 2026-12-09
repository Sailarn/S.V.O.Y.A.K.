import { describe, expect, it } from 'vitest';
import { createGate, type PreloadCount, percentOf, preloadFiles } from '@/lib/preloadRound';

describe('preloadFiles', () => {
  it('loads one file at a time, in order', async () => {
    const log: string[] = [];
    const warm = async (url: string) => {
      log.push(`start ${url}`);
      await Promise.resolve();
      log.push(`end ${url}`);
    };

    await preloadFiles({
      urls: ['a', 'b'],
      warm,
      gate: createGate(),
      signal: new AbortController().signal,
      onProgress: () => undefined,
    });

    expect(log).toEqual(['start a', 'end a', 'start b', 'end b']);
  });

  it('starts nothing new while the gate is shut, and goes on once it opens', async () => {
    const loaded: string[] = [];
    const gate = createGate();
    gate.set(false);

    const run = preloadFiles({
      urls: ['a'],
      warm: async (url) => {
        loaded.push(url);
      },
      gate,
      signal: new AbortController().signal,
      onProgress: () => undefined,
    });
    await Promise.resolve();
    const whileShut = [...loaded];
    gate.set(true);
    await run;

    expect(whileShut).toEqual([]);
    expect(loaded).toEqual(['a']);
  });

  it('goes on past a file that fails', async () => {
    const loaded: string[] = [];

    await preloadFiles({
      urls: ['a', 'b'],
      warm: async (url) => {
        if (url === 'a') throw new Error('gone');
        loaded.push(url);
      },
      gate: createGate(),
      signal: new AbortController().signal,
      onProgress: () => undefined,
    });

    expect(loaded).toEqual(['b']);
  });

  it('stops waiting at a shut gate once the run is called off', async () => {
    const gate = createGate();
    gate.set(false);
    const controller = new AbortController();
    const loaded: string[] = [];

    const run = preloadFiles({
      urls: ['a'],
      warm: async (url) => {
        loaded.push(url);
      },
      gate,
      signal: controller.signal,
      onProgress: () => undefined,
    });
    controller.abort();
    await run;

    expect(loaded).toEqual([]);
  });

  it('does not wait at a shut gate for a run already called off — the next round came first', async () => {
    const gate = createGate();
    gate.set(false);
    const controller = new AbortController();
    controller.abort();

    const finished = await Promise.race([
      preloadFiles({
        urls: ['a'],
        warm: async () => undefined,
        gate,
        signal: controller.signal,
        onProgress: () => undefined,
      }).then(() => 'finished'),
      new Promise((resolve) => setTimeout(() => resolve('still waiting'), 50)),
    ]);

    expect(finished).toBe('finished');
  });

  it('counts every file it gets past, a failed one as failed', async () => {
    const counts: PreloadCount[] = [];

    await preloadFiles({
      urls: ['a', 'b', 'c'],
      warm: async (url) => {
        if (url === 'c') throw new Error('gone');
      },
      gate: createGate(),
      signal: new AbortController().signal,
      onProgress: (count) => counts.push(count),
    });

    expect(counts).toEqual([
      { done: 1, total: 3, failed: 0 },
      { done: 2, total: 3, failed: 0 },
      { done: 3, total: 3, failed: 1 },
    ]);
  });

  it('says at once that a round with nothing to load is loaded', async () => {
    const counts: PreloadCount[] = [];

    await preloadFiles({
      urls: [],
      warm: async () => undefined,
      gate: createGate(),
      signal: new AbortController().signal,
      onProgress: (count) => counts.push(count),
    });

    expect(counts).toEqual([{ done: 0, total: 0, failed: 0 }]);
  });
});

describe('percentOf', () => {
  it('is the share done, rounded down, and whole for nothing to load', () => {
    expect(percentOf({ done: 2, total: 3, failed: 0 })).toBe(66);
    expect(percentOf({ done: 0, total: 0, failed: 0 })).toBe(100);
  });
});
