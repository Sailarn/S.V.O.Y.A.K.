import { HEARTBEAT_MS, SILENCE_LIMIT_MS } from '@/net/timings';

/** Asks for a sign of life every beat, and gives the socket up once a ping has gone
 *  unanswered for too long (D-135). */
export class Heartbeat {
  private beat: ReturnType<typeof setInterval> | null = null;
  /** When the oldest ping the server has not answered yet — nor said anything since — was
   *  sent. Silence is counted from there, never from the last thing heard: a hidden page's
   *  timers can be held back a minute, and a quiet minute is not a dead socket. */
  private unansweredSince: number | null = null;

  constructor(
    private readonly ping: (at: number) => void,
    private readonly onSilence: () => void,
  ) {}

  start(): void {
    this.stop();
    this.unansweredSince = null;
    this.beat = setInterval(() => {
      const now = Date.now();
      if (this.unansweredSince !== null && now - this.unansweredSince > SILENCE_LIMIT_MS) {
        this.onSilence();
        return;
      }
      this.unansweredSince ??= now;
      this.ping(now);
    }, HEARTBEAT_MS);
  }

  /** The server said something: whatever was unanswered is answered. */
  heard(): void {
    this.unansweredSince = null;
  }

  stop(): void {
    if (this.beat !== null) clearInterval(this.beat);
    this.beat = null;
  }
}
