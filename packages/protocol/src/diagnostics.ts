import { z } from 'zod';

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
] as const;

const Value = z.union([z.string().max(300), z.number(), z.boolean(), z.null()]);

export const DiagnosticReport = z.object({
  t: z.literal('diag'),
  kind: z.enum(DIAGNOSTIC_KINDS),
  data: z.record(z.string().max(40), Value).refine((data) => Object.keys(data).length <= 20),
});
export type DiagnosticReport = z.infer<typeof DiagnosticReport>;
