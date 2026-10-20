// The script the game puts into every module's frame, before the module's own code
// (docs/03-modules.md §6): it gives the module `svoyak.ready()` and, from it, the `game` the
// spec describes, turning each call into one of the bridge's messages (`moduleBridge.ts`) to
// the page that holds the frame, and each message back into the module's callbacks. Plain
// JavaScript, as the frame runs it; nothing in it reaches beyond `parent.postMessage`.

export const BRIDGE_SCRIPT = `(() => {
  const listeners = { view: [], input: [], timeUp: [], race: [], pause: [], endRequested: [] };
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
      press: () => send({ t: 'press' }),
    },
    onRace: (listener) => { listeners.race.push(listener); },
    media: {
      url: (name) => init.assets[name],
      play: (name, options = {}) => send({ t: 'media', action: 'play', name, ...options }),
      stop: () => send({ t: 'media', action: 'stop' }),
    },
    onPause: (listener) => { listeners.pause.push(listener); },
    onEndRequested: (listener) => { listeners.endRequested.push(listener); },
    finish: (result) => send({ t: 'finish', scores: result.scores ?? [], summary: result.summary ?? '' }),
  };

  window.addEventListener('message', (event) => {
    if (event.source !== parent) return;
    const message = event.data;
    if (!message || typeof message.t !== 'string') return;
    if (message.t === 'init') {
      init = message;
      if (message.view !== undefined) lastView = message.view;
      resolveReady(game);
    } else if (message.t === 'view') {
      lastView = message.view;
      tell('view', message.view);
    } else if (message.t === 'input') {
      tell('input', message.from, message.data);
    } else if (message.t === 'timer') {
      timers[message.name] = { remainingMs: message.remainingMs, running: message.running, at: Date.now() };
    } else if (message.t === 'timeUp') {
      tell('timeUp', message.name);
    } else if (message.t === 'race') {
      if (message.winner !== null) tell('race', message.winner);
    } else if (message.t === 'pause') {
      tell('pause', message.paused);
    } else if (message.t === 'endRequested') {
      tell('endRequested');
    } else if (message.t === 'clock') {
      offsetMs = message.now - Date.now();
    }
  });

  Object.defineProperty(window, 'svoyak', {
    value: Object.freeze({ ready: () => { send({ t: 'ready' }); return ready; } }),
    writable: false,
    configurable: false,
  });
})();`;
