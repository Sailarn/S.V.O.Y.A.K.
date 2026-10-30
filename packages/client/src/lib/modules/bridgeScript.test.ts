import { describe, expect, it } from 'vitest';
import { BRIDGE_SCRIPT, SCRIPT_LINES_SLOT } from '@/lib/modules/bridgeScript';

type Listener = (event: Record<string, unknown>) => void;

/** Runs the bridge in a frame of its own: a window that hears messages from its parent and
 *  records what it posts up. `script` is the bridge as the frame's page has it. */
function frame(script = BRIDGE_SCRIPT) {
  const posted: unknown[] = [];
  const listeners: Record<string, Listener[]> = {};
  const parent = { postMessage: (message: unknown) => posted.push(message) };
  const window: Record<string, unknown> = {
    addEventListener: (type: string, listener: Listener) => {
      listeners[type] = [...(listeners[type] ?? []), listener];
    },
  };
  new Function('window', 'parent', script)(window, parent);
  const svoyak = window.svoyak as { ready: () => Promise<Record<string, unknown>> };
  const dispatch = (type: string, event: Record<string, unknown>) => {
    for (const listener of listeners[type] ?? []) listener(event);
  };
  const fromParent = (data: unknown) => dispatch('message', { source: parent, data });
  const fromElsewhere = (data: unknown) => dispatch('message', { source: {}, data });
  return { posted, svoyak, fromParent, fromElsewhere, window, dispatch };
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

    game.controls({ answering: 1, host: ['verdict', 'multiplier'] });
    fromParent({
      t: 'control',
      from: { role: 'host', seat: null },
      control: 'right',
      multiplier: 0.5,
    });

    expect(posted.at(-1)).toEqual({
      t: 'controls',
      controls: { answering: 1, host: ['verdict', 'multiplier'] },
    });
    expect(used).toEqual([[{ role: 'host', seat: null }, 'right', undefined, 0.5]]);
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

  it("tells the game what the module's own code threw, and in which file and line", async () => {
    const { posted, svoyak, fromParent } = frame();
    const ready = svoyak.ready();
    fromParent(INIT);
    const game = (await ready) as { onView: (listener: (view: unknown) => void) => void };
    const thrown = new TypeError("Cannot read properties of undefined (reading 'lastChild')");
    thrown.stack = `TypeError: ${thrown.message}\n    at draw (play.js:121:43)`;
    game.onView(() => {
      throw thrown;
    });

    fromParent({ t: 'view', view: {} });

    expect(posted.at(-1)).toEqual({
      t: 'error',
      message: `TypeError: ${thrown.message}`,
      at: 'play.js:121',
    });
  });

  it("finds the file and line from the page's line, where that is all the browser gives", () => {
    const lines = JSON.stringify([{ file: 'play.js', line: 20, lines: 200 }]);
    const { posted, dispatch } = frame(BRIDGE_SCRIPT.replace(SCRIPT_LINES_SLOT, lines));
    const thrown = new Error('no stage');
    thrown.stack = '@about:srcdoc:140:43';

    dispatch('unhandledrejection', { reason: thrown });

    expect(posted).toEqual([{ t: 'error', message: 'Error: no stage', at: 'play.js:121' }]);
  });

  it('reports each error once, and no more than a few', () => {
    const { posted, dispatch } = frame();

    for (let round = 0; round < 3; round++) {
      for (let index = 0; index < 8; index++) {
        dispatch('error', { error: new Error(`broken ${index}`), message: '', filename: '' });
      }
    }

    expect(posted).toHaveLength(5);
  });

  it('takes a control named alone as the list of one it means', async () => {
    const { posted, svoyak, fromParent } = frame();
    const ready = svoyak.ready();
    fromParent(INIT);
    const game = (await ready) as { controls: (controls: unknown) => void };

    game.controls({ answering: 2, host: 'verdict', all: 'pass', seats: { 2: 'answer' } });

    expect(posted.at(-1)).toEqual({
      t: 'controls',
      controls: { answering: 2, host: ['verdict'], all: ['pass'], seats: { 2: ['answer'] } },
    });
  });
});
