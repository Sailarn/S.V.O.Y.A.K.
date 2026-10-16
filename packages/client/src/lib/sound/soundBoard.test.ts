import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ROOM = { kind: 'room', roomId: 'room' } as const;

/** A stand-in for the browser's audio: counts what is decoded, plays nothing. */
class FakeAudioContext {
  static decoded = 0;
  static made: FakeAudioContext[] = [];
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
  private listeners: (() => void)[] = [];
  addEventListener(_type: string, listener: () => void) {
    this.listeners.push(listener);
  }
  /** The browser changes its state, and says so. */
  become(state: string) {
    this.state = state;
    for (const listener of this.listeners) listener();
  }
  constructor() {
    FakeAudioContext.made.push(this);
  }
}

async function freshBoard() {
  vi.resetModules();
  return import('@/lib/sound/soundBoard');
}

const fetched: string[] = [];

beforeEach(() => {
  fetched.length = 0;
  FakeAudioContext.decoded = 0;
  FakeAudioContext.made = [];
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

describe('playSound', () => {
  it('wakes the sound up again when the browser has put it to sleep', async () => {
    const board = await freshBoard();
    board.unlockSounds();
    const context = FakeAudioContext.made[0];
    if (!context) throw new Error('no audio context');
    context.state = 'suspended';

    board.playSound({ ...ROOM, id: 'a' }, 1);

    expect(context.resume).toHaveBeenCalled();
  });
});

describe('soundIsOn', () => {
  it('is off until the first tap switches sound on, and says when that changes', async () => {
    const board = await freshBoard();
    const heard: boolean[] = [];
    board.onSoundChange(() => heard.push(board.soundIsOn()));
    const before = board.soundIsOn();

    board.unlockSounds();
    FakeAudioContext.made[0]?.become('suspended');

    expect(before).toBe(false);
    expect(heard).toEqual([true, false]);
  });
});
