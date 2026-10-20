import {
  MODULE_API,
  type ModuleManifest,
  type ModuleViewer,
  readFromModule,
  resultProblem,
  type ToModule,
} from '@svoyak/protocol';

// The game's side of the bridge, all in one browser (docs/03-modules.md §4, §9): «Тест модуля»
// runs every copy of a module side by side — the host's (the brain), the players', the TV —
// and this is what stands between them, as the server will in a game: it hands each copy its
// start, carries the brain's views out and the others' inputs in, keeps the brain's state for
// a reload, runs the timers and the buzzer, and checks the result.

export interface TablePlayer {
  seat: number;
  name: string;
  pic: string | null;
}

/** One copy of the module: who it is, and how to reach its frame. */
interface Copy {
  viewer: ModuleViewer;
  post: (message: ToModule) => void;
}

interface Timer {
  remainingMs: number;
  runningSince: number | null;
  handle: ReturnType<typeof setTimeout> | null;
}

export type TableEvent =
  | { kind: 'result'; scores: { seat: number; delta: number; note?: string }[]; summary: string }
  | { kind: 'refused'; copy: string; reason: string };

export class LocalTable {
  private readonly copies = new Map<string, Copy>();
  private readonly timers = new Map<string, Timer>();
  private state: unknown;
  private views: { host?: unknown; all?: unknown; seats?: Record<string, unknown> } = {};
  private race: { seats: number[] } | null = null;

  constructor(
    private readonly cell: {
      manifest: ModuleManifest;
      content: unknown;
      settings: unknown;
      players: TablePlayer[];
      picker: number | null;
      price: number;
      language: 'uk' | 'ru' | 'en';
      assets: Record<string, string>;
    },
    private readonly onEvent: (event: TableEvent) => void,
    private readonly now: () => number = Date.now,
  ) {}

  /** A copy's frame is up; it says `ready` before anything reaches it. */
  connect(id: string, viewer: ModuleViewer, post: (message: ToModule) => void): void {
    this.copies.set(id, { viewer, post });
  }

  disconnect(id: string): void {
    this.copies.delete(id);
  }

  /** What one copy sent, checked as the game will (`readFromModule`) and acted on only when
   *  that copy may send it. */
  receive(id: string, raw: unknown): void {
    const copy = this.copies.get(id);
    const message = readFromModule(raw);
    if (!copy) return;
    if (!message) {
      this.onEvent({ kind: 'refused', copy: id, reason: 'a message the game does not take' });
      return;
    }
    const brain = copy.viewer.brain;
    const brainOnly = ['save', 'show', 'timer', 'race', 'media', 'finish'];
    if (!brain && brainOnly.includes(message.t)) {
      this.onEvent({ kind: 'refused', copy: id, reason: `«${message.t}» is the brain's alone` });
      return;
    }

    if (message.t === 'ready') copy.post(this.initFor(copy.viewer));
    if (message.t === 'save') this.state = message.state;
    if (message.t === 'show') {
      this.views = message.views;
      for (const each of this.copies.values()) {
        if (!each.viewer.brain) each.post({ t: 'view', view: this.viewOf(each.viewer) });
      }
    }
    if (message.t === 'input' && copy.viewer.role !== 'watcher') {
      const from = { role: copy.viewer.role as 'host' | 'player', seat: copy.viewer.seat };
      this.toBrain({ t: 'input', from, data: message.data });
    }
    if (message.t === 'timer') this.timer(message.action, message.name, message.ms ?? 0);
    if (message.t === 'race')
      this.race = message.action === 'open' ? { seats: message.seats ?? this.seats() } : null;
    if (message.t === 'press') this.press(copy.viewer.seat);
    if (message.t === 'finish') this.finish(message);
  }

  /** The host's «Завершити»: the brain is asked to finish now. */
  requestEnd(): void {
    this.toBrain({ t: 'endRequested' });
  }

  private seats(): number[] {
    return this.cell.players.map((player) => player.seat);
  }

  private initFor(viewer: ModuleViewer): ToModule {
    const { manifest: _manifest, content, ...cell } = this.cell;
    const view = viewer.brain ? undefined : this.viewOf(viewer);
    return {
      t: 'init',
      api: MODULE_API,
      me: viewer,
      ...cell,
      ...(viewer.brain ? { content } : {}),
      ...(viewer.brain && this.state !== undefined ? { saved: this.state } : {}),
      ...(view === undefined ? {} : { view }),
    };
  }

  /** The view a copy draws: its seat's own, or everyone's; the host's for the host. */
  private viewOf(viewer: ModuleViewer): unknown {
    if (viewer.role === 'host') return this.views.host ?? this.views.all;
    const own = viewer.seat === null ? undefined : this.views.seats?.[String(viewer.seat)];
    return own ?? this.views.all;
  }

  private toBrain(message: ToModule): void {
    for (const copy of this.copies.values()) if (copy.viewer.brain) copy.post(message);
  }

  private broadcast(message: ToModule): void {
    for (const copy of this.copies.values()) copy.post(message);
  }

  private timer(action: 'start' | 'pause' | 'resume' | 'stop', name: string, ms: number): void {
    const existing = this.timers.get(name);
    if (existing?.handle) clearTimeout(existing.handle);
    const now = this.now();
    const left = (timer: Timer) =>
      timer.runningSince === null
        ? timer.remainingMs
        : timer.remainingMs - (now - timer.runningSince);

    if (action === 'stop') {
      this.timers.delete(name);
      return;
    }
    const remainingMs = action === 'start' ? ms : existing ? Math.max(0, left(existing)) : 0;
    const running = action !== 'pause';
    const timer: Timer = { remainingMs, runningSince: running ? now : null, handle: null };
    if (running) {
      timer.handle = setTimeout(() => {
        this.timers.delete(name);
        this.toBrain({ t: 'timeUp', name });
      }, remainingMs);
    }
    this.timers.set(name, timer);
    this.broadcast({ t: 'timer', name, remainingMs, running });
  }

  /** In the test the first press wins: every copy is in this one browser, at one clock. */
  private press(seat: number | null): void {
    if (!this.race || seat === null || !this.race.seats.includes(seat)) return;
    this.race = null;
    this.broadcast({ t: 'race', open: false, winner: seat });
  }

  private finish(result: {
    scores: { seat: number; delta: number; note?: string | undefined }[];
    summary: string;
  }): void {
    const problem = resultProblem(result, {
      seats: this.seats(),
      price: this.cell.price,
      maxScore: this.cell.manifest.limits.maxScore,
    });
    if (problem) {
      this.onEvent({ kind: 'refused', copy: 'brain', reason: problem });
      return;
    }
    for (const timer of this.timers.values()) if (timer.handle) clearTimeout(timer.handle);
    this.timers.clear();
    const scores = result.scores.map(({ seat, delta, note }) => ({
      seat,
      delta,
      ...(note === undefined ? {} : { note }),
    }));
    this.onEvent({ kind: 'result', scores, summary: result.summary });
  }
}
