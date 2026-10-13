import { z } from 'zod';

/** A screen tells the room how far it has loaded the current round's media (D-134): every
 *  tenth, and once at the end with how many files failed. */
export const PreloadProgress = z.object({
  t: z.literal('preload_progress'),
  roundIndex: z.number().int().min(0),
  percent: z.number().int().min(0).max(100),
  failed: z.number().int().min(0),
});
export type PreloadProgress = z.infer<typeof PreloadProgress>;

/** How far a seat has loaded the round's media, for its card (D-134). Sent on its own, not
 *  as a room update: a dozen of these a round would otherwise carry the whole room each. */
export const SeatPreload = z.object({
  t: z.literal('seat_preload'),
  seat: z.number().int(),
  roundIndex: z.number().int(),
  percent: z.number().int(),
});
export type SeatPreload = z.infer<typeof SeatPreload>;
