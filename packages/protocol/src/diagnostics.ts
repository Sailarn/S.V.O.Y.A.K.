import { z } from 'zod';

/** The cookie naming a browser in the diagnostics log: the page sets it, and every media
 *  request and socket from that browser carries it, so the log can say who asked for what.
 *  Tabs of one browser share it. */
export const BROWSER_COOKIE = 'svoyak-browser';

/** What a screen tells the server's diagnostics log (D-137): how it is doing, never a move
 *  in the game. Nothing in the game reads it; with the log switched off it is dropped. */
export const DIAGNOSTIC_KINDS = [
  'rtt',
  'reconnected',
  'mediaReady',
  'mediaStall',
  'mediaError',
  'soundOn',
  'soundOff',
  // Every press of the buzzer or the pass button, with the button's state, sent or not.
  'press',
  // The screen asked for the whole room: a patch did not fit the view it holds.
  'resync',
  // A message the screen could not send: its connection was not open.
  'dropped',
] as const;

const Value = z.union([z.string().max(300), z.number(), z.boolean(), z.null()]);

export const DiagnosticReport = z.object({
  t: z.literal('diag'),
  kind: z.enum(DIAGNOSTIC_KINDS),
  data: z.record(z.string().max(40), Value).refine((data) => Object.keys(data).length <= 20),
});
export type DiagnosticReport = z.infer<typeof DiagnosticReport>;
