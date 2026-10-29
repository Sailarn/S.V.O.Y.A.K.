// The frame's own time, which a game pause stops (D-184): the bridge (`bridgeScript.ts`) runs
// it before the module's code and freezes it while the game is paused, so a module that never
// listens for `onPause` still stands still — its timeouts and intervals, its animation frames,
// `Date` and `performance.now()`, its CSS and Web animations, the sound and video it plays
// itself — and carries on from the same moment. Plain JavaScript, as the frame runs it: a
// function of the frame's `window`, each part taken over only where that window has it.

export const FRAME_CLOCK_SCRIPT = `((window) => {
  const realDateNow = (window.Date ?? Date).now.bind(window.Date ?? Date);
  let frozenAt = null;
  let lostMs = 0;
  const lost = () => lostMs + (frozenAt === null ? 0 : realDateNow() - frozenAt);
  let nextId = 1;

  // Timeouts and intervals: each kept with the time it has left, re-armed on a thaw.
  const timers = new Map();
  const realSetTimeout = window.setTimeout ? window.setTimeout.bind(window) : null;
  const realClearTimeout = window.clearTimeout ? window.clearTimeout.bind(window) : null;
  const arm = (id, timer) => {
    timer.startedAt = realDateNow();
    timer.handle = realSetTimeout(() => {
      if (timer.every === null) timers.delete(id);
      else {
        timer.left = timer.every;
        arm(id, timer);
      }
      if (typeof timer.callback === 'function') timer.callback(...timer.args);
    }, timer.left);
  };
  const addTimer = (callback, ms, args, repeat) => {
    const id = nextId++;
    const delay = Math.max(0, Number(ms) || 0);
    const timer = { callback, args, left: delay, every: repeat ? delay : null, handle: null, startedAt: 0 };
    timers.set(id, timer);
    if (frozenAt === null) arm(id, timer);
    return id;
  };
  const removeTimer = (id) => {
    const timer = timers.get(id);
    if (!timer) return;
    realClearTimeout(timer.handle);
    timers.delete(id);
  };
  if (realSetTimeout && realClearTimeout) {
    window.setTimeout = (callback, ms, ...args) => addTimer(callback, ms, args, false);
    window.setInterval = (callback, ms, ...args) => addTimer(callback, ms, args, true);
    window.clearTimeout = removeTimer;
    window.clearInterval = removeTimer;
  }

  // Animation frames: held while frozen, asked for again on a thaw, their stamp without the
  // time the pause took.
  const frames = new Map();
  const realRequestFrame = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : null;
  const realCancelFrame = window.cancelAnimationFrame ? window.cancelAnimationFrame.bind(window) : null;
  const askFrame = (id, frame) => {
    frame.handle = realRequestFrame((stamp) => {
      frames.delete(id);
      frame.callback(stamp - lost());
    });
  };
  if (realRequestFrame && realCancelFrame) {
    window.requestAnimationFrame = (callback) => {
      const id = nextId++;
      const frame = { callback, handle: null };
      frames.set(id, frame);
      if (frozenAt === null) askFrame(id, frame);
      return id;
    };
    window.cancelAnimationFrame = (id) => {
      const frame = frames.get(id);
      if (!frame) return;
      realCancelFrame(frame.handle);
      frames.delete(id);
    };
  }

  // The clocks: they stand still while frozen, and leave out the time the pause took.
  const now = () => realDateNow() - lost();
  if (window.Date) {
    const RealDate = window.Date;
    RealDate.now = now;
    window.Date = new Proxy(RealDate, {
      construct: (target, args, newTarget) =>
        Reflect.construct(target, args.length === 0 ? [now()] : args, newTarget),
      apply: () => new RealDate(now()).toString(),
    });
  }
  if (window.performance) {
    const realPerformanceNow = window.performance.now.bind(window.performance);
    window.performance.now = () => realPerformanceNow() - lost();
  }

  // Sound and video the module plays itself, in the page or not; Web Audio.
  const media = new Set();
  const waiting = new Set();
  const Media = window.HTMLMediaElement;
  const realPlay = Media ? Media.prototype.play : null;
  if (Media) {
    Media.prototype.play = function play() {
      media.add(this);
      if (frozenAt === null) return realPlay.call(this);
      waiting.add(this);
      return Promise.resolve();
    };
  }
  const contexts = [];
  if (window.AudioContext) {
    window.AudioContext = class extends window.AudioContext {
      constructor(...args) {
        super(...args);
        contexts.push(this);
      }
    };
  }

  const held = { animations: [], contexts: [] };
  const freeze = () => {
    if (frozenAt !== null) return;
    frozenAt = realDateNow();
    for (const timer of timers.values()) {
      realClearTimeout(timer.handle);
      timer.left = Math.max(0, timer.left - (frozenAt - timer.startedAt));
    }
    for (const frame of frames.values()) realCancelFrame(frame.handle);
    const document = window.document;
    const animations = document && document.getAnimations ? document.getAnimations() : [];
    held.animations = animations.filter((animation) => animation.playState === 'running');
    for (const animation of held.animations) animation.pause();
    const inPage = document ? [...document.querySelectorAll('audio, video')] : [];
    for (const element of [...media, ...inPage]) {
      if (element.paused) continue;
      element.pause();
      waiting.add(element);
    }
    held.contexts = contexts.filter((context) => context.state === 'running');
    for (const context of held.contexts) void context.suspend();
  };
  const thaw = () => {
    if (frozenAt === null) return;
    lostMs += realDateNow() - frozenAt;
    frozenAt = null;
    for (const [id, timer] of timers) arm(id, timer);
    for (const [id, frame] of frames) askFrame(id, frame);
    for (const animation of held.animations) animation.play();
    for (const element of waiting) realPlay.call(element).catch(() => {});
    waiting.clear();
    for (const context of held.contexts) void context.resume();
    held.animations = [];
    held.contexts = [];
  };
  return { freeze, thaw, realNow: realDateNow };
})`;
