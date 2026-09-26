import { z } from 'zod';

/** Where the server says it can be reached from other devices (D-99). */
export const NETWORK_PATH = '/api/network';

export interface NetworkInfo {
  /** The address the server is published at (`SVOYAK_PUBLIC_URL`), when it is set — the one
   *  every shared link uses. */
  publicUrl: string | null;
  /** This machine's own addresses on its local networks, for a game run at home. */
  lanAddresses: string[];
}

/** The host puts the game's QR code, PIN and link on every screen at the table, or takes it
 *  down (D-99). Host only. */
export const ShowShare = z.object({
  t: z.literal('show_share'),
  shown: z.boolean(),
});
export type ShowShare = z.infer<typeof ShowShare>;
