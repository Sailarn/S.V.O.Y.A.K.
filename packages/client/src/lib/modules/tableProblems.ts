// What the test table tells a module's author when the module breaks a rule of the bridge
// (docs/03-modules.md §9, §10): what happened, and what to do instead.

/** How long a copy has to say it is ready, and the brain to show its first view (§9). */
export const READY_MS = 5_000;
/** How long the brain has to finish once the host ends it (§6.7). */
export const END_MS = 3_000;

const seconds = (ms: number) => ms / 1000;

export const TABLE_PROBLEMS = {
  neverReady: `the module never called svoyak.ready() within ${seconds(READY_MS)} seconds. Call it as the first thing in play.js, and do everything else in its .then.`,
  neverShown: `the brain (the host's copy) never called game.show(…) within ${seconds(READY_MS)} seconds of starting. Show every screen its first view as soon as the module starts.`,
  neverFinished: `the module did not call game.finish(…) within ${seconds(END_MS)} seconds of the host's «end». Listen with game.onEndRequested(…) and finish at once with what the players have so far.`,
  flood: ({ burst, perSecond }: { burst: number; perSecond: number }) =>
    `the module sent more than the game takes — ${burst} messages at once, ${perSecond} a second after that; the rest were dropped. Send a view or an input when something changes, not in a loop.`,
  unreadable: 'a message the game does not take',
  brainOnly: (type: string) => `«${type}» is the brain's alone`,
} as const;
