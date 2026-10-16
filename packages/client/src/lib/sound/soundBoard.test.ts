import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ROOM = { kind: 'room', roomId: 'room' } as const;

/** A stand-in for the browser's audio: counts what is decoded, plays nothing. */
class FakeAudioContext {
  static decoded = 0;
  state = 'running';
  currentTime = 0;
  destination = {};
  decodeAudioData = vi.fn(async () => {
    FakeAudioContext.decoded += 1;
    return { duration: 1 };
  });
  createGain() {
    return { gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() };
  }
  createBufferSource() {
    return { buffer: null, loop: false, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
  }
  resume = vi.fn(async () => undefined);
}

async function freshBoard() {
  vi.resetModules();
  return import('@/lib/sound/soundBoard');
}

const fetched: string[] = [];

beforeEach(() => {
  fetched.length = 0;
  FakeAudioContext.decoded = 0;
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      fetched.push(url);
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
    }),
  );
});

afterEach(() => vi.unstubAllGlobals());

describe('preloadSounds', () => {
  it('fetches every sound before its moment, even before sound is switched on', async () => {
    const board = await freshBoard();

    board.preloadSounds([
      { ...ROOM, id: 'a' },
      { ...ROOM, id: 'b' },
    ]);
    await vi.waitFor(() => expect(fetched).toHaveLength(2));
  });

  it('decodes them the moment sound is switched on, once each', async () => {
    const board = await freshBoard();
    board.preloadSounds([
      { ...ROOM, id: 'a' },
      { ...ROOM, id: 'b' },
    ]);

    board.unlockSounds();
    board.playSound({ ...ROOM, id: 'a' }, 1);

    await vi.waitFor(() => expect(FakeAudioContext.decoded).toBe(2));
    expect(fetched).toHaveLength(2);
  });
});
