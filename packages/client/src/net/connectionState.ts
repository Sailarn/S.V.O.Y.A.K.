export type ConnectionStatus = 'connecting' | 'online' | 'offline';

export interface ConnectionState {
  status: ConnectionStatus;
  /** Seconds until the next attempt; only meaningful while offline. */
  retryIn: number;
  /** Server clock at the moment of the welcome, kept for reference. */
  serverTime: number | null;
  /** This browser's best current guess at the gap between its own clock and the
   *  server's (D-07, refined by D-55): add it to `Date.now()` to estimate the server's
   *  clock right now. Seeded from the `welcome` message, then replaced by whichever
   *  `ping`/`pong` round trip had the lowest latency in each periodic sync burst — never
   *  trusted for anything the server itself does not also clamp or verify; a bad guess
   *  here costs fairness and a countdown's own accuracy, never safety. */
  offsetMs: number;
}
