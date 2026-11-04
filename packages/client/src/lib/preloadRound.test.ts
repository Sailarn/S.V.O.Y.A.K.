import type { BoardRound } from '@svoyak/protocol';
import { parsePackage } from '@svoyak/siq';
import { SAMPLE_PACK_XML } from '@svoyak/siq/testing';
import { describe, expect, it } from 'vitest';
import {
  createGate,
  type PreloadCount,
  percentOf,
  preloadFiles,
  type RoundFile,
  roundFiles,
  spent,
} from '@/lib/preloadRound';
import { mediaUrl } from '@/net/packs';

const pack = parsePackage(SAMPLE_PACK_XML);
const PACK_ID = 'a'.repeat(64);

function file(url: string, themeIndex = 0, questionIndex = 0): RoundFile {
  return { url, cells: [{ themeIndex, questionIndex }] };
}

describe('roundFiles', () => {
  it("lists every file the round's questions and answers show, once each", () => {
    const urls = roundFiles(pack, PACK_ID, 0).map((each) => each.url);

    expect(urls).toContain(mediaUrl(PACK_ID, 'Images/i (1).jpg'));
    expect(urls).toContain(mediaUrl(PACK_ID, 'Audio/theme.mp3'));
    expect(urls).toContain(mediaUrl(PACK_ID, 'Video/відповідь.mp4'));
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('leaves out text and links the pack never pulled in', () => {
    const urls = roundFiles(pack, PACK_ID, 0).map((each) => each.url);

    expect(urls.every((url) => url.startsWith(`/api/packs/${PACK_ID}/media/`))).toBe(true);
  });

  it("lists a module cell's song, named in its content, with the round's other files", () => {
    const withSong = structuredClone(pack);
    const cell = withSong.rounds[0]?.themes[0]?.questions[0];
    if (!cell) throw new Error('the sample pack has no first cell');
    cell.module = {
      ref: 'guess-the-song@1.6.0',
      content: { song: 'Joji - Glimpse.mp3', start: 12, artist: 'Joji', title: 'Glimpse' },
      settings: {},
    };

    const urls = roundFiles(withSong, PACK_ID, 0).map((each) => each.url);

    expect(urls).toContain(mediaUrl(PACK_ID, 'Audio/Joji - Glimpse.mp3'));
    expect(urls).not.toContain(mediaUrl(PACK_ID, 'Audio/Joji'));
  });

  it('is empty for a round the pack does not have', () => {
    expect(roundFiles(pack, PACK_ID, 9)).toEqual([]);
  });
});

describe('spent', () => {
  const round: BoardRound = {
    name: 'Перший',
    kind: 'normal',
    themes: [
      {
        name: 'Кіно',
        questions: [
          { price: 100, played: true },
          { price: 200, played: false },
        ],
      },
    ],
  };

  it('is true once every cell that shows the file has been played', () => {
    expect(spent(round, [{ themeIndex: 0, questionIndex: 0 }])).toBe(true);
  });

  it('is false while any cell that shows it is still to play', () => {
    const cells = [
      { themeIndex: 0, questionIndex: 0 },
      { themeIndex: 0, questionIndex: 1 },
    ];

    expect(spent(round, cells)).toBe(false);
  });
});

describe('preloadFiles', () => {
  it('loads one file at a time, in order', async () => {
    const log: string[] = [];
    const warm = async (url: string) => {
      log.push(`start ${url}`);
      await Promise.resolve();
      log.push(`end ${url}`);
    };

    await preloadFiles({
      files: [file('a'), file('b')],
      warm,
      isSpent: () => false,
      gate: createGate(),
      signal: new AbortController().signal,
      onProgress: () => undefined,
    });

    expect(log).toEqual(['start a', 'end a', 'start b', 'end b']);
  });

  it('skips a file whose questions have all been played by the time it comes up', async () => {
    const loaded: string[] = [];

    await preloadFiles({
      files: [file('a', 0, 0), file('b', 0, 1)],
      warm: async (url) => {
        loaded.push(url);
      },
      isSpent: (cells) => cells[0]?.questionIndex === 1,
      gate: createGate(),
      signal: new AbortController().signal,
      onProgress: () => undefined,
    });

    expect(loaded).toEqual(['a']);
  });

  it('starts nothing new while the gate is shut, and goes on once it opens', async () => {
    const loaded: string[] = [];
    const gate = createGate();
    gate.set(false);

    const run = preloadFiles({
      files: [file('a')],
      warm: async (url) => {
        loaded.push(url);
      },
      isSpent: () => false,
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
      files: [file('a'), file('b')],
      warm: async (url) => {
        if (url === 'a') throw new Error('gone');
        loaded.push(url);
      },
      isSpent: () => false,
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
      files: [file('a')],
      warm: async (url) => {
        loaded.push(url);
      },
      isSpent: () => false,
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
        files: [file('a')],
        warm: async () => undefined,
        isSpent: () => false,
        gate,
        signal: controller.signal,
        onProgress: () => undefined,
      }).then(() => 'finished'),
      new Promise((resolve) => setTimeout(() => resolve('still waiting'), 50)),
    ]);

    expect(finished).toBe('finished');
  });

  it('counts every file it gets past, a skipped one as done and a failed one as failed', async () => {
    const counts: PreloadCount[] = [];

    await preloadFiles({
      files: [file('a', 0, 0), file('b', 0, 1), file('c', 0, 2)],
      warm: async (url) => {
        if (url === 'c') throw new Error('gone');
      },
      isSpent: (cells) => cells[0]?.questionIndex === 1,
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
      files: [],
      warm: async () => undefined,
      isSpent: () => false,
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
