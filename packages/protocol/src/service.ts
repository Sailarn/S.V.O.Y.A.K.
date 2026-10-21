import { z } from 'zod';

/** Whether the server takes games right now (D-169): open; taking no new games, the ones on
 *  playing to their end; or paused, every game held and no media served. The owner sets it
 *  from the admin, or the traffic brake does. */

export const SERVICE_PATH = '/api/service';

export const ServiceMode = {
  open: 'open',
  noNewGames: 'noNewGames',
  paused: 'paused',
} as const;
export type ServiceMode = (typeof ServiceMode)[keyof typeof ServiceMode];

/** Who stopped it: the owner by hand, or the traffic brake on its own. */
export const ServiceStopper = { owner: 'owner', traffic: 'traffic' } as const;
export type ServiceStopper = (typeof ServiceStopper)[keyof typeof ServiceStopper];

export interface ServiceState {
  mode: ServiceMode;
  /** Null while open. */
  by: ServiceStopper | null;
  since: number | null;
}

/** The server's mode, told to every screen as it connects and whenever it changes. */
export const ServiceChanged = z.object({
  t: z.literal('service'),
  state: z.custom<ServiceState>(),
});
export type ServiceChanged = z.infer<typeof ServiceChanged>;
