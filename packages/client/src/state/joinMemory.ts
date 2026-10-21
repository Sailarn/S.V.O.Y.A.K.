import type { Role } from '@svoyak/protocol';
import type { PreloadReport } from '@/state/seatPreload';

export interface JoinRequest {
  roomId: string;
  role: Role;
  password?: string;
  pin?: string;
}

/** What this screen asked and said, to ask and say again after a dropped connection. */
export const joinMemory: {
  /** The last thing this browser asked to join. */
  lastJoin: JoinRequest | null;
  /** What this screen last said about its preload. */
  lastPreloadReport: PreloadReport | null;
} = { lastJoin: null, lastPreloadReport: null };
