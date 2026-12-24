import type { ModuleManifest, ToModule } from '@svoyak/protocol';
import { describe, expect, it, vi } from 'vitest';
import { LocalTable } from '@/lib/modules/localTable';
import type { TableEvent } from '@/lib/modules/tableTypes';

const MANIFEST = {
  id: 'speed-round',
  version: '1.0.0',
  api: 1,
  name: { uk: 'Самий Умний', ru: 'Самый Умный', en: 'The Smartest' },
  players: { min: 1, max: 1 },
  content: { type: 'object' },
  settings: { type: 'object' },
  limits: { maxScore: 60 },
  assets: [],
} as ModuleManifest;

/** A table with the host's copy (the brain), player 1's phone and the watcher, each one's messages
 *  kept. */
function table() {
  const events: TableEvent[] = [];
  const local = new LocalTable(
    {
      manifest: MANIFEST,
      content: { questions: [{ text: 'Столиця Португалії?', answer: 'Лісабон' }] },
      settings: { seconds: 60 },
      players: [{ seat: 1, name: 'Player 1', pic: null }],
      picker: 1,
      price: 100,
      language: 'uk',
      assets: {},
    },
    (event) => events.push(event),
  );
  const inbox: Record<string, ToModule[]> = { host: [], player1: [], watcher: [] };
  local.connect('host', { role: 'host', seat: null, brain: true }, (message) =>
    inbox.host?.push(message),
  );
  local.connect('player1', { role: 'player', seat: 1, brain: false }, (message) =>
    inbox.player1?.push(message),
  );
  local.connect('watcher', { role: 'watcher', seat: null, brain: false }, (message) =>
    inbox.watcher?.push(message),
  );
  for (const id of ['host', 'player1', 'watcher']) local.receive(id, { t: 'ready' });
  return { local, events, inbox };
}

describe('LocalTable', () => {
  it('gives the content to the brain alone', () => {
    const { inbox } = table();

    expect(inbox.host?.[0]).toMatchObject({
      t: 'init',
      content: { questions: [{ answer: 'Лісабон' }] },
    });
    expect(inbox.player1?.[0]).not.toHaveProperty('content');
    expect(inbox.watcher?.[0]).not.toHaveProperty('content');
  });

  it("carries the brain's views out — a seat its own, everyone else the shared one", () => {
    const { local, inbox } = table();

    local.receive('host', {
      t: 'show',
      views: { all: { q: 1 }, seats: { '1': { q: 1, field: true } } },
    });

    expect(inbox.player1?.at(-1)).toEqual({ t: 'view', view: { q: 1, field: true } });
    expect(inbox.watcher?.at(-1)).toEqual({ t: 'view', view: { q: 1 } });
  });

  it("carries a player's input to the brain, tagged with who sent it — never a watcher's", () => {
    const { local, inbox } = table();

    local.receive('player1', { t: 'input', data: { answer: 'Лісабон' } });
    local.receive('watcher', { t: 'input', data: { answer: 'forged' } });

    const inputs = inbox.host?.filter((message) => message.t === 'input');
    expect(inputs).toEqual([
      { t: 'input', from: { role: 'player', seat: 1 }, data: { answer: 'Лісабон' } },
    ]);
  });

  it("refuses the brain's own moves from anyone else", () => {
    const { local, events } = table();

    local.receive('player1', { t: 'finish', scores: [{ seat: 1, delta: 6000 }], summary: '' });

    expect(events).toEqual([
      { kind: 'refused', copy: 'player1', reason: "«finish» is the brain's alone" },
    ]);
  });

  it("tells the author what any copy's code threw, where, and to take the fix back — once", () => {
    const { local, events } = table();

    local.receive('watcher', { t: 'error', message: 'TypeError: card is null', at: 'play.js:121' });
    local.receive('player1', { t: 'error', message: 'TypeError: card is null', at: 'play.js:121' });
    local.receive('host', { t: 'error', message: 'Script error.' });

    expect(events).toEqual([
      {
        kind: 'threw',
        copy: 'watcher',
        reason:
          'play.js, line 121, threw "TypeError: card is null". Fix it there, and send back the whole changed file.',
      },
      {
        kind: 'threw',
        copy: 'host',
        reason:
          'the module threw an error this browser hides the details of. Run the test in Chrome to see which line, and send that to the chat.',
      },
    ]);
  });

  it('starts a reloaded brain from its last saved state', () => {
    const { local, inbox } = table();
    local.receive('host', { t: 'save', state: { index: 4 } });

    local.receive('host', { t: 'ready' });

    expect(inbox.host?.at(-1)).toMatchObject({ t: 'init', saved: { index: 4 } });
  });

  it('takes a result within the limits, and turns away one beyond them', () => {
    const { local, events } = table();

    local.receive('host', { t: 'finish', scores: [{ seat: 1, delta: 99_999 }], summary: '' });
    local.receive('host', {
      t: 'finish',
      scores: [{ seat: 1, delta: 700, note: '7 / 10' }],
      summary: '7 з 10',
    });

    expect(events[0]).toMatchObject({ kind: 'refused' });
    expect(events[1]).toEqual({
      kind: 'result',
      scores: [{ seat: 1, delta: 700, note: '7 / 10' }],
      summary: '7 з 10',
    });
  });
});

describe("LocalTable's own checks", () => {
  it("tells the author when a copy never says it's ready, or the brain never shows a view", () => {
    vi.useFakeTimers();
    const events: TableEvent[] = [];
    const local = new LocalTable(
      {
        manifest: MANIFEST,
        content: {},
        settings: {},
        players: [],
        picker: null,
        price: 100,
        language: 'uk',
        assets: {},
      },
      (event) => events.push(event),
    );
    local.connect('host', { role: 'host', seat: null, brain: true }, () => {});
    local.connect('watcher', { role: 'watcher', seat: null, brain: false }, () => {});
    local.receive('host', { t: 'ready' });

    vi.advanceTimersByTime(5_000);

    expect(events.map((event) => event.kind === 'refused' && event.copy)).toEqual([
      'watcher',
      'host',
    ]);
    expect(events[0]).toMatchObject({ reason: expect.stringContaining('svoyak.ready()') });
    expect(events[1]).toMatchObject({ reason: expect.stringContaining('game.show') });
    local.close();
    vi.useRealTimers();
  });

  it('tells the author when the brain does not finish within 3 seconds of the end', () => {
    vi.useFakeTimers();
    const { local, events } = table();
    local.receive('host', { t: 'show', views: { all: {} } });

    local.requestEnd();
    vi.advanceTimersByTime(3_000);

    expect(events.at(-1)).toMatchObject({
      kind: 'refused',
      reason: expect.stringContaining('game.finish'),
    });
    local.close();
    vi.useRealTimers();
  });
});

describe('a flood of messages', () => {
  it('drops what a copy sends beyond its budget for the second, and says so once', () => {
    const { local, events, inbox } = table();
    const before = inbox.host?.length ?? 0;

    for (let message = 0; message < 200; message += 1) {
      local.receive('player1', { t: 'input', data: { message } });
    }

    const carried = (inbox.host?.length ?? 0) - before;
    expect(carried).toBeLessThanOrEqual(60);
    expect(events.filter((event) => event.kind === 'refused')).toHaveLength(1);
    local.close();
  });
});

describe("the game's controls", () => {
  it('shows what the brain switches on, and carries a use to it only when it is on for them', () => {
    const { local, inbox } = table();
    local.use({ role: 'player', seat: 1 }, { control: 'pass' });

    local.receive('host', {
      t: 'controls',
      controls: { answering: 1, host: ['verdict'], all: [], seats: { '1': ['answer', 'pass'] } },
    });
    local.use({ role: 'player', seat: 1 }, { control: 'answer', value: 'Лісабон' });
    local.use({ role: 'host', seat: null }, { control: 'next' });
    local.use({ role: 'host', seat: null }, { control: 'right' });

    expect(local.currentScreen().controls).toMatchObject({ answering: 1, host: ['verdict'] });
    expect(inbox.host?.filter((message) => message.t === 'control')).toEqual([
      { t: 'control', from: { role: 'player', seat: 1 }, control: 'answer', value: 'Лісабон' },
      { t: 'control', from: { role: 'host', seat: null }, control: 'right' },
    ]);
  });

  it('remembers who passed the whole question', () => {
    const { local } = table();
    local.receive('host', { t: 'controls', controls: { all: ['pass', 'passAll'] } });

    local.use({ role: 'player', seat: 1 }, { control: 'passAll' });

    expect(local.currentScreen().passedAll).toEqual([1]);
  });

  it('refuses controls from anyone but the brain', () => {
    const { local, events } = table();

    local.receive('player1', { t: 'controls', controls: { host: ['verdict'] } });

    expect(local.currentScreen().controls.host).toEqual([]);
    expect(events).toEqual([
      { kind: 'refused', copy: 'player1', reason: "«controls» is the brain's alone" },
    ]);
  });

  it('gives the race to the first press of a seat it is open for, and closes the buzzer', () => {
    const { local, inbox } = table();
    local.receive('host', { t: 'race', action: 'open', seats: [1] });

    local.press(2);
    local.press(1);

    expect(local.currentScreen().race).toBeNull();
    expect(inbox.host?.at(-1)).toEqual({ t: 'race', open: false, winner: 1 });
  });

  it('plays what the brain plays until it stops it or finishes', () => {
    const { local } = table();

    local.receive('host', { t: 'media', action: 'play', file: 'set.mp3', loop: true });
    const playing = local.currentScreen().media;
    local.receive('host', { t: 'finish', scores: [], summary: '' });

    expect(playing).toMatchObject({ source: { file: 'set.mp3' }, loop: true });
    expect(local.currentScreen().media).toBeNull();
  });

  it('tells the brain alone that what it played has ended — nothing, once it has stopped', () => {
    const { local, inbox } = table();
    local.receive('host', { t: 'media', action: 'play', name: 'intro' });

    local.mediaEnded();
    local.receive('host', { t: 'media', action: 'stop' });
    local.mediaEnded();

    expect(inbox.host?.filter((message) => message.t === 'mediaEnd')).toHaveLength(1);
    expect(inbox.watcher?.some((message) => message.t === 'mediaEnd')).toBe(false);
  });
});
