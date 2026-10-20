import { describe, expect, it } from 'vitest';
import { BRIDGE_SCRIPT } from '@/lib/modules/bridgeScript';

/** Runs the bridge in a frame of its own: a window that hears messages from its parent and
 *  records what it posts up. */
function frame() {
  const posted: unknown[] = [];
  const handlers: ((event: { source: unknown; data: unknown }) => void)[] = [];
  const parent = { postMessage: (message: unknown) => posted.push(message) };
  const window: Record<string, unknown> = {
    addEventListener: (_type: string, handler: (typeof handlers)[number]) => handlers.push(handler),
  };
  new Function('window', 'parent', BRIDGE_SCRIPT)(window, parent);
  const svoyak = window.svoyak as { ready: () => Promise<Record<string, unknown>> };
  const fromParent = (data: unknown) => {
    for (const handler of handlers) handler({ source: parent, data });
  };
  const fromElsewhere = (data: unknown) => {
    for (const handler of handlers) handler({ source: {}, data });
  };
  return { posted, svoyak, fromParent, fromElsewhere, window };
}

const INIT = {
  t: 'init',
  api: 1,
  me: { role: 'host', seat: null, brain: true },
  players: [{ seat: 1, name: 'Оксана', pic: null }],
  picker: 1,
  price: 100,
  settings: { seconds: 60 },
  language: 'uk',
  content: { questions: [] },
  assets: { intro: 'blob:intro' },
};

describe('the bridge in a module frame', () => {
  it('asks the game for its start, and hands the module `game` once it comes', async () => {
    const { posted, svoyak, fromParent } = frame();

    const ready = svoyak.ready();
    fromParent(INIT);
    const game = (await ready) as { price: number; media: { url: (name: string) => string } };

    expect(posted).toEqual([{ t: 'ready' }]);
    expect(game.price).toBe(100);
    expect(game.media.url('intro')).toBe('blob:intro');
  });

  it("turns the module's calls into the bridge's messages", async () => {
    const { posted, svoyak, fromParent } = frame();
    const ready = svoyak.ready();
    fromParent(INIT);
    const game = (await ready) as {
      show: (views: unknown) => void;
      timer: { start: (name: string, ms: number) => void };
      finish: (result: unknown) => void;
    };

    game.show({ all: { index: 0 } });
    game.timer.start('set', 60_000);
    game.finish({ scores: [{ seat: 1, delta: 700 }], summary: '7 / 10' });

    expect(posted.slice(1)).toEqual([
      { t: 'show', views: { all: { index: 0 } } },
      { t: 'timer', action: 'start', name: 'set', ms: 60_000 },
      { t: 'finish', scores: [{ seat: 1, delta: 700 }], summary: '7 / 10' },
    ]);
  });

  it("hands a view to the module's renderer, and hears nothing but its own parent", async () => {
    const posts = frame();
    const ready = posts.svoyak.ready();
    posts.fromParent(INIT);
    const game = (await ready) as { onView: (listener: (view: unknown) => void) => void };
    const seen: unknown[] = [];
    game.onView((view) => seen.push(view));

    posts.fromParent({ t: 'view', view: { index: 3 } });
    posts.fromElsewhere({ t: 'view', view: { forged: true } });

    expect(seen).toEqual([{ index: 3 }]);
  });

  it("switches the game's controls on, and hands their use to the module", async () => {
    const { posted, svoyak, fromParent } = frame();
    const ready = svoyak.ready();
    fromParent(INIT);
    const game = (await ready) as {
      controls: (controls: unknown) => void;
      onControl: (listener: (...used: unknown[]) => void) => void;
    };
    const used: unknown[] = [];
    game.onControl((...args) => used.push(args));

    game.controls({ answering: 1, host: ['verdict'] });
    fromParent({ t: 'control', from: { role: 'host', seat: null }, control: 'right' });

    expect(posted.at(-1)).toEqual({ t: 'controls', controls: { answering: 1, host: ['verdict'] } });
    expect(used).toEqual([[{ role: 'host', seat: null }, 'right', undefined]]);
  });

  it('cannot have its `svoyak` swapped by the module', () => {
    const { window, svoyak } = frame();

    try {
      window.svoyak = { ready: () => 'forged' };
    } catch {
      // A strict-mode module gets an error; either way nothing changes.
    }

    expect(window.svoyak).toBe(svoyak);
    expect(Object.isFrozen(svoyak)).toBe(true);
  });
});
