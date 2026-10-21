/** A game's diagnostics log read back for a person (D-164): every screen with how its
 *  connection, round trips and media went, and a timeline of what went wrong — the view
 *  that says what needs fixing after a game night. */

/** Thresholds past which something is worth a line in the timeline. */
const SLOW_ROUND_TRIP_MS = 500;
const LONG_OFFLINE_MS = 3_000;
const LONG_STALL_MS = 2_000;
const SLOW_MEDIA_MS = 5_000;
/** Closes that are a page or a program going away on purpose, not a dropped connection:
 *  normal, going away, and closed without a code. A lost network is 1006. */
const CLEAN_CLOSES = new Set([1000, 1001, 1005]);

export interface ScreenSummary {
  name: string;
  role: string;
  seat: number | null;
  device: string;
  joins: number;
  drops: number;
  longestOfflineMs: number;
  roundTrip: { minMs: number; averageMs: number; maxMs: number } | null;
  media: { files: number; megabytes: number; unfinished: number; failed: number };
  slowestMediaMs: number;
  stalls: number;
}

export interface Problem {
  at: string;
  who: string;
  what: string;
}

export interface GameSummary {
  screens: ScreenSummary[];
  problems: Problem[];
  lines: number;
}

type Line = Record<string, unknown> & { at?: string; kind?: string };

/** "iPhone · Safari", "Mac · Chrome" — enough to tell the table's devices apart. */
export function deviceOf(agent: string): string {
  const system = /iPhone/.test(agent)
    ? 'iPhone'
    : /iPad/.test(agent)
      ? 'iPad'
      : /Android/.test(agent)
        ? 'Android'
        : /Mac OS X/.test(agent)
          ? 'Mac'
          : /Windows/.test(agent)
            ? 'Windows'
            : /Linux/.test(agent)
              ? 'Linux'
              : 'unknown';
  const browser = /Edg\//.test(agent)
    ? 'Edge'
    : /CriOS|Chrome\//.test(agent)
      ? 'Chrome'
      : /FxiOS|Firefox\//.test(agent)
        ? 'Firefox'
        : /Safari\//.test(agent)
          ? 'Safari'
          : /Mobile\//.test(agent)
            ? 'app'
            : 'other';
  return `${system} · ${browser}`;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function number(value: unknown): number {
  return typeof value === 'number' ? value : 0;
}

function emptyScreen(line: Line): ScreenSummary {
  return {
    name: text(line.name),
    role: text(line.role),
    seat: typeof line.seat === 'number' ? line.seat : null,
    device: deviceOf(text(line.agent)),
    joins: 0,
    drops: 0,
    longestOfflineMs: 0,
    roundTrip: null,
    media: { files: 0, megabytes: 0, unfinished: 0, failed: 0 },
    slowestMediaMs: 0,
    stalls: 0,
  };
}

/** Reads a room's log lines into its summary. A line that is not JSON is skipped. */
export function summarize(log: string): GameSummary {
  const lines: Line[] = [];
  for (const raw of log.split('\n')) {
    if (!raw.trim()) continue;
    try {
      lines.push(JSON.parse(raw) as Line);
    } catch {
      // A line cut short by a crash.
    }
  }

  /** Screens by person, as their name and role say: a reconnect is the same screen. */
  const screens = new Map<string, ScreenSummary>();
  /** Which person a browser cookie belongs to, for the media it fetched. */
  const byBrowser = new Map<string, ScreenSummary>();
  const problems: Problem[] = [];
  const keyOf = (line: Line) => `${text(line.role)}:${text(line.name)}`;
  const screenOf = (line: Line) => {
    const key = keyOf(line);
    const screen = screens.get(key) ?? emptyScreen(line);
    screens.set(key, screen);
    return screen;
  };
  const problem = (line: Line, who: string, what: string) =>
    problems.push({ at: text(line.at), who, what });

  for (const line of lines) {
    if (line.kind === 'connection' && line.role) {
      const screen = screenOf(line);
      if (typeof line.browser === 'string') byBrowser.set(line.browser, screen);
      if (line.event === 'joined') {
        screen.joins += 1;
        if (line.agent) screen.device = deviceOf(text(line.agent));
      }
      if (line.event === 'closed' && !CLEAN_CLOSES.has(number(line.code))) {
        screen.drops += 1;
        problem(line, screen.name, `connection dropped (code ${number(line.code)})`);
      }
    }
    if (line.kind === 'screen' && line.role) {
      const screen = screenOf(line);
      const ms = number(line.ms);
      if (line.report === 'rtt') {
        screen.roundTrip = {
          minMs: Math.min(screen.roundTrip?.minMs ?? Number.POSITIVE_INFINITY, number(line.minMs)),
          averageMs: number(line.averageMs),
          maxMs: Math.max(screen.roundTrip?.maxMs ?? 0, number(line.maxMs)),
        };
        if (number(line.maxMs) > SLOW_ROUND_TRIP_MS) {
          problem(line, screen.name, `round trip up to ${number(line.maxMs)} ms`);
        }
      }
      if (line.report === 'reconnected') {
        const offline = number(line.offlineMs);
        screen.longestOfflineMs = Math.max(screen.longestOfflineMs, offline);
        if (offline > LONG_OFFLINE_MS) {
          problem(line, screen.name, `offline ${Math.round(offline / 1000)} s, then back`);
        }
      }
      if (line.report === 'mediaReady') {
        screen.slowestMediaMs = Math.max(screen.slowestMediaMs, ms);
        if (ms > SLOW_MEDIA_MS)
          problem(line, screen.name, `${text(line.file)} took ${ms} ms to be ready`);
      }
      if (line.report === 'mediaStall') {
        screen.stalls += 1;
        if (ms > LONG_STALL_MS) problem(line, screen.name, `${text(line.file)} stalled ${ms} ms`);
      }
      if (line.report === 'mediaError') {
        screen.media.failed += 1;
        problem(line, screen.name, `${text(line.file)} could not play`);
      }
    }
    if (line.kind === 'media' || line.kind === 'sound') {
      const screen = byBrowser.get(text(line.browser));
      const status = number(line.status);
      if (screen) {
        screen.media.files += 1;
        screen.media.megabytes += number(line.bytes) / (1024 * 1024);
        if (line.finished === false) screen.media.unfinished += 1;
      }
      if (status >= 400) {
        if (screen) screen.media.failed += 1;
        problem(line, screen?.name ?? 'a browser', `${text(line.file)} answered ${status}`);
      }
    }
  }

  for (const screen of screens.values()) {
    screen.media.megabytes = Math.round(screen.media.megabytes * 10) / 10;
  }
  return { screens: [...screens.values()], problems, lines: lines.length };
}
