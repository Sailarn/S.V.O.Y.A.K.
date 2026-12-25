import { MODULE_ERROR_MAX_CHARS } from '@svoyak/protocol';
import { FRAME_CLOCK_SCRIPT } from '@/lib/modules/frameClock';

// The script the game puts into every module's frame, before the module's own code
// (docs/03-modules.md §6): it gives the module `svoyak.ready()` and, from it, the `game` the
// spec describes, turning each call into one of the bridge's messages (`moduleBridge.ts`) to
// the page that holds the frame, and each message back into the module's callbacks. The
// buzzer, the answer field and the host's verdict are the game's, never the module's (D-155):
// the brain switches them on with `game.controls` and hears them with `game.onControl`. Plain
// JavaScript, as the frame runs it; nothing in it reaches beyond `parent.postMessage`.

/** Where the frame's page puts the line each of the module's scripts starts on
 *  (`frameDocument`): an array literal, empty until it is filled in. */
export const SCRIPT_LINES_SLOT = '[/* the module scripts, by line */]';

/** The most errors one copy reports: the first few say what is wrong; a loop of them would
 *  only flood the author's list. */
const MOST_ERRORS = 5;

export const BRIDGE_SCRIPT = `(() => {
  const clock = (${FRAME_CLOCK_SCRIPT})(window);
  const listeners = { view: [], input: [], control: [], timeUp: [], race: [], pause: [], endRequested: [], mediaEnd: [] };
  const timers = {};
  let init = null;
  let lastView;
  let offsetMs = 0;
  let resolveReady;
  const ready = new Promise((resolve) => { resolveReady = resolve; });
  const send = (message) => parent.postMessage(message, '*');

  // The module's own errors, told to the game with the file and line they came from, so the
  // test table can tell the author. Chromium names the file (each script ends with its
  // sourceURL); WebKit gives the page's line, turned back into the file's from where each
  // script starts in the page.
  const scripts = ${SCRIPT_LINES_SLOT};
  const reported = new Set();
  const placeOf = (trace) => {
    for (const line of String(trace ?? '').split('\\n')) {
      const found = /([\\w./-]+):(\\d+):\\d+\\)?\\s*$/.exec(line);
      if (!found) continue;
      const [, file, digits] = found;
      const row = Number(digits);
      if (file.endsWith('.js')) return file + ':' + row;
      const script = scripts.find((each) => row >= each.line && row < each.line + each.lines);
      if (script) return script.file + ':' + (row - script.line + 1);
    }
    return undefined;
  };
  const report = (error, at) => {
    const named = error instanceof Error ? error.name + ': ' + error.message : String(error);
    const message = named.slice(0, ${MODULE_ERROR_MAX_CHARS});
    const place = placeOf(error instanceof Error ? error.stack : undefined) ?? at;
    const key = message + ' ' + place;
    if (reported.has(key) || reported.size >= ${MOST_ERRORS}) return;
    reported.add(key);
    send(place === undefined ? { t: 'error', message } : { t: 'error', message, at: place.slice(0, ${MODULE_ERROR_MAX_CHARS}) });
  };
  window.addEventListener('error', (event) => {
    const at = event.filename ? placeOf(event.filename + ':' + event.lineno + ':' + event.colno) : undefined;
    report(event.error ?? event.message, at);
  });
  window.addEventListener('unhandledrejection', (event) => report(event.reason));

  // One control named alone — \`host: 'verdict'\` — is taken as the list of one it means: an
  // easy slip for a model, and the game would refuse the whole call over it.
  const asList = (value) => (typeof value === 'string' ? [value] : value);
  const asLists = (controls) => {
    if (!controls || typeof controls !== 'object') return controls;
    const listed = { ...controls };
    if ('host' in listed) listed.host = asList(listed.host);
    if ('all' in listed) listed.all = asList(listed.all);
    if (listed.seats && typeof listed.seats === 'object') {
      listed.seats = Object.fromEntries(Object.entries(listed.seats).map(([seat, held]) => [seat, asList(held)]));
    }
    return listed;
  };

  const tell = (kind, ...values) => {
    for (const listener of listeners[kind]) {
      try { listener(...values); } catch (error) { report(error); }
    }
  };

  const game = {
    get me() { return init.me; },
    get players() { return init.players; },
    get picker() { return init.picker; },
    get price() { return init.price; },
    get settings() { return init.settings; },
    get language() { return init.language; },
    get content() { return init.content; },
    get saved() { return init.saved; },
    save: (state) => send({ t: 'save', state }),
    show: (views) => send({ t: 'show', views }),
    onInput: (listener) => { listeners.input.push(listener); },
    controls: (controls) => send({ t: 'controls', controls: asLists(controls) }),
    onControl: (listener) => { listeners.control.push(listener); },
    onView: (listener) => {
      listeners.view.push(listener);
      if (lastView !== undefined) listener(lastView);
    },
    input: (data) => send({ t: 'input', data }),
    now: () => clock.realNow() + offsetMs,
    timer: {
      start: (name, ms) => send({ t: 'timer', action: 'start', name, ms }),
      pause: (name) => send({ t: 'timer', action: 'pause', name }),
      resume: (name) => send({ t: 'timer', action: 'resume', name }),
      stop: (name) => send({ t: 'timer', action: 'stop', name }),
      get: (name) => {
        const timer = timers[name];
        if (!timer) return null;
        const passed = timer.running ? Date.now() - timer.at : 0;
        return { remainingMs: Math.max(0, timer.remainingMs - passed), running: timer.running };
      },
    },
    onTimer: (listener) => { listeners.timeUp.push(listener); },
    race: {
      open: (options = {}) => send({ t: 'race', action: 'open', ...(options.seats ? { seats: options.seats } : {}) }),
      close: () => send({ t: 'race', action: 'close' }),
    },
    onRace: (listener) => { listeners.race.push(listener); },
    media: {
      url: (name) => init.assets[name],
      play: (name, options = {}) => send({ t: 'media', action: 'play', name, ...options }),
      playFile: (file, options = {}) => send({ t: 'media', action: 'play', file, ...options }),
      stop: () => send({ t: 'media', action: 'stop' }),
      cue: (name, options = {}) => send({ t: 'cue', name, ...options }),
      onEnd: (listener) => { listeners.mediaEnd.push(listener); },
    },
    onPause: (listener) => { listeners.pause.push(listener); },
    onEndRequested: (listener) => { listeners.endRequested.push(listener); },
    finish: (result) => send({ t: 'finish', scores: result.scores ?? [], summary: result.summary ?? '', ...(result.recap ? { recap: result.recap } : {}) }),
  };

  // What each message from the game does, by its \`t\`.
  const handlers = {
    init: (message) => {
      init = message;
      if (message.view !== undefined) lastView = message.view;
      resolveReady(game);
    },
    view: (message) => {
      lastView = message.view;
      tell('view', message.view);
    },
    input: (message) => tell('input', message.from, message.data),
    control: (message) => tell('control', message.from, message.control, message.value, message.multiplier),
    timer: (message) => {
      timers[message.name] = { remainingMs: message.remainingMs, running: message.running, at: Date.now() };
    },
    timeUp: (message) => tell('timeUp', message.name),
    race: (message) => { if (message.winner !== null) tell('race', message.winner); },
    pause: (message) => tell('pause', message.paused),
    endRequested: () => tell('endRequested'),
    mediaEnd: () => tell('mediaEnd'),
    clock: (message) => { offsetMs = message.now - clock.realNow(); },
    // The game's pause: the frame's own time stands still until it runs again (D-184).
    freeze: (message) => (message.frozen ? clock.freeze() : clock.thaw()),
    // The game checking the page still runs: a page stuck in a loop never answers.
    ping: () => send({ t: 'pong' }),
  };

  window.addEventListener('message', (event) => {
    if (event.source !== parent) return;
    const message = event.data;
    if (!message || typeof message.t !== 'string' || !Object.hasOwn(handlers, message.t)) return;
    handlers[message.t](message);
  });

  Object.defineProperty(window, 'svoyak', {
    value: Object.freeze({ ready: () => { send({ t: 'ready' }); return ready; } }),
    writable: false,
    configurable: false,
  });
})();`;
