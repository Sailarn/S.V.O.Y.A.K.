/** The server's clock as this browser best guesses it (D-07, D-55): bursts of ping round
 *  trips, the quickest of each burst taken as the truest, repeated for the life of a
 *  connection. */

/** How many round trips one clock-sync burst samples, keeping only the one with the
 *  lowest round-trip time (D-55) — a single sample is exactly what made the old
 *  `welcome`-only offset visibly disagree between browsers on different network paths. */
const SYNC_SAMPLES = 5;
/** A short pause between one round trip finishing and the next one starting, within a
 *  burst — spread out just enough to sample genuinely different moments rather than
 *  hammering the socket. */
const SYNC_SAMPLE_GAP_MS = 150;
/** A round trip that takes longer than this is a lost cause for this sample, not worth
 *  waiting on — move on to the next one rather than stalling the whole burst. */
const PING_TIMEOUT_MS = 2_000;
/** How often a whole new burst re-runs for the life of a connection, so drift and a
 *  network path whose latency changes mid-session both get corrected, not just guessed
 *  once at connect. */
const RESYNC_INTERVAL_MS = 45_000;
/** One clock-sync round trip's own estimate (D-55): the server's clock, roughly, at the
 *  trip's own midpoint, minus this browser's clock at that same midpoint — the classic
 *  NTP halving, assuming the trip's latency is roughly symmetric in both directions —
 *  alongside how long the round trip itself took, so the caller can prefer whichever
 *  sample is least likely to have been slowed by a congested moment. */
export function syncSample(
  sentAt: number,
  serverAt: number,
  receivedAt: number,
): { offset: number; rtt: number } {
  return { offset: serverAt - (sentAt + receivedAt) / 2, rtt: receivedAt - sentAt };
}

/** One connection's running clock sync: `ping` sends a round trip, `apply` takes the
 *  offset each burst settles on. */
export class ClockSync {
  private best: { offset: number; rtt: number } | null = null;
  private samplesLeft = 0;
  /** The send time of whichever `ping` is still awaiting its `pong` — `Pong.echo` is
   *  matched against this rather than assumed to arrive in order. */
  private pendingPingAt: number | null = null;
  private pingTimeout: ReturnType<typeof setTimeout> | null = null;
  private syncTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly ping: (at: number) => void,
    private readonly apply: (offsetMs: number) => void,
  ) {}

  /** Starts one clock-sync burst (D-55): `SYNC_SAMPLES` round trips, applying whichever
   *  had the lowest latency once they are all in (or given up on), then scheduling the
   *  next burst — a running estimate for the life of the connection, not one guess. */
  start(): void {
    this.best = null;
    this.samplesLeft = SYNC_SAMPLES;
    this.continueSync();
  }

  /** Sends the burst's next ping, or — once `samplesLeft` is spent — applies whichever
   *  sample won and schedules the next burst. Either the next step in the burst or the
   *  step that ends it; never just "send one more ping". */
  private continueSync(): void {
    if (this.syncTimer !== null) clearTimeout(this.syncTimer);
    if (this.samplesLeft <= 0) {
      if (this.best) this.apply(this.best.offset);
      this.syncTimer = setTimeout(() => this.start(), RESYNC_INTERVAL_MS);
      return;
    }

    this.samplesLeft -= 1;
    const sentAt = Date.now();
    this.pendingPingAt = sentAt;
    this.ping(sentAt);

    if (this.pingTimeout !== null) clearTimeout(this.pingTimeout);
    this.pingTimeout = setTimeout(() => {
      // This one round trip is a lost cause — move on rather than stall the whole burst
      // on a single dropped or unusually slow reply.
      this.pendingPingAt = null;
      this.continueSync();
    }, PING_TIMEOUT_MS);
  }

  onPong(serverAt: number, echo: number): void {
    if (this.pendingPingAt === null || echo !== this.pendingPingAt) return;
    if (this.pingTimeout !== null) clearTimeout(this.pingTimeout);
    this.pendingPingAt = null;

    const sample = syncSample(echo, serverAt, Date.now());
    if (!this.best || sample.rtt < this.best.rtt) this.best = sample;
    this.syncTimer = setTimeout(() => this.continueSync(), SYNC_SAMPLE_GAP_MS);
  }

  stop(): void {
    if (this.syncTimer !== null) clearTimeout(this.syncTimer);
    if (this.pingTimeout !== null) clearTimeout(this.pingTimeout);
    this.syncTimer = null;
    this.pingTimeout = null;
    this.pendingPingAt = null;
  }
}
