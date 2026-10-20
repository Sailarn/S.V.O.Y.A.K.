// The script the game puts into every module's frame, before the module's own code
// (docs/03-modules.md §6): it gives the module `svoyak.ready()` and, from it, the `game` the
// spec describes, turning each call into one of the bridge's messages (`moduleBridge.ts`) to
// the page that holds the frame, and each message back into the module's callbacks. The
// buzzer, the answer field and the host's verdict are the game's, never the module's (D-155):
// the brain switches them on with `game.controls` and hears them with `game.onControl`. Plain
// JavaScript, as the frame runs it; nothing in it reaches beyond `parent.postMessage`.

export const BRIDGE_SCRIPT = `(() => {
  const listeners = { view: [], input: [], control: [], timeUp: [], race: [], pause: [], endRequested: [], mediaEnd: [] };
  const timers = {};
  let init = null;
  let lastView;
  let offsetMs = 0;
  let resolveReady;
  const ready = new Promise((resolve) => { resolveReady = resolve; });
  const send = (message) => parent.postMessage(message, '*');
  const tell = (kind, ...values) => {
    for (const listener of listeners[kind]) {
      try { listener(...values); } catch (error) { console.error(error); }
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
    controls: (controls) => send({ t: 'controls', controls }),
    onControl: (listener) => { listeners.control.push(listener); },
    onView: (listener) => {
      listeners.view.push(listener);
      if (lastView !== undefined) listener(lastView);
    },
    input: (data) => send({ t: 'input', data }),
    now: () => Date.now() + offsetMs,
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
      onEnd: (listener) => { listeners.mediaEnd.push(listener); },
    },
    onPause: (listener) => { listeners.pause.push(listener); },
    onEndRequested: (listener) => { listeners.endRequested.push(listener); },
    finish: (result) => send({ t: 'finish', scores: result.scores ?? [], summary: result.summary ?? '' }),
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
    control: (message) => tell('control', message.from, message.control, message.value),
    timer: (message) => {
      timers[message.name] = { remainingMs: message.remainingMs, running: message.running, at: Date.now() };
    },
    timeUp: (message) => tell('timeUp', message.name),
    race: (message) => { if (message.winner !== null) tell('race', message.winner); },
    pause: (message) => tell('pause', message.paused),
    endRequested: () => tell('endRequested'),
    mediaEnd: () => tell('mediaEnd'),
    clock: (message) => { offsetMs = message.now - Date.now(); },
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
