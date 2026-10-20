import {
  BRAIN_ONLY_MESSAGES,
  type ControlUse,
  type FromModule,
  type HostControl,
  MODULE_API,
  type ModuleControls,
  type ModuleManifest,
  type ModuleViewer,
  type PlayerControl,
  readFromModule,
  resultProblem,
  type ToModule,
} from '@svoyak/protocol';

// The game's side of the bridge, all in one browser (docs/03-modules.md §4, §9): «Тест модуля»
// runs every copy of a module side by side — the host's (the brain), the players', the TV —
// and this is what stands between them, as the server will in a game: it hands each copy its
// start, carries the brain's views out and the others' inputs in, keeps the brain's state for
// a reload, runs the timers and the buzzer, and checks the result.

/** How long a copy has to say it is ready, and the brain to show its first view (§9). */
const READY_MS = 5_000;
/** How long the brain has to finish once the host ends it (§6.7). */
const END_MS = 3_000;
/** The most messages a copy may send in a second (§10's floods); more are dropped. */
const MESSAGES_PER_SECOND = 60;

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

type Handler<Type extends FromModule['t']> = (
  id: string,
  copy: Copy,
  message: Extract<FromModule, { t: Type }>,
) => void;

/** What the game draws around the module's stage (D-155): its controls, and the buzzer
 *  while a race is open — the seats it is open for. */
export interface TableScreen {
  controls: ModuleControls;
  race: number[] | null;
  /** What each seat last typed in the game's answer field — for the host's verdict. */
  answers: Record<number, string>;
  /** The module's proposed result, once it has finished, for the host to accept or decline. */
  proposal: ModuleResult | null;
}

export interface ModuleResult {
  scores: { seat: number; delta: number; note?: string }[];
  summary: string;
}

const NO_CONTROLS: ModuleControls = {
  answering: null,
  hostAnswer: null,
  host: [],
  all: [],
  seats: {},
};

/** Which host control each verdict-or-move belongs to. */
const HOST_USES: Record<HostControl, ControlUse['control'][]> = {
  verdict: ['right', 'wrong'],
  next: ['next'],
};

/** A seat's own controls, or everyone's. */
export function seatControls(controls: ModuleControls, seat: number): PlayerControl[] {
  return controls.seats[String(seat)] ?? controls.all;
}

export type TableEvent =
  | ({ kind: 'result' } & ModuleResult)
  | { kind: 'refused'; copy: string; reason: string };

export class LocalTable {
  private readonly copies = new Map<string, Copy>();
  private readonly timers = new Map<string, Timer>();
  private state: unknown;
  private views: { host?: unknown; all?: unknown; seats?: Record<string, unknown> } = {};
  private screen: TableScreen = { controls: NO_CONTROLS, race: null, answers: {}, proposal: null };
  private readonly screenListeners = new Set<() => void>();
  private readonly ready = new Set<string>();
  private shown = false;
  private finished = false;
  private readonly watches: ReturnType<typeof setTimeout>[] = [];
  /** Each copy's messages in the current second, and whether it was told it went over. */
  private readonly sent = new Map<string, { second: number; count: number; told: boolean }>();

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

  /** A copy's frame is up; it says `ready` before anything reaches it — within 5 seconds, or
   *  the author is told (§9), and a brain shows its first view within 5 seconds of that. */
  connect(id: string, viewer: ModuleViewer, post: (message: ToModule) => void): void {
    this.copies.set(id, { viewer, post });
    this.watch(READY_MS, () => {
      if (!this.copies.has(id) || this.ready.has(id)) return;
      this.problem(
        id,
        `the module never called svoyak.ready() within ${READY_MS / 1000} seconds. Call it as the first thing in play.js, and do everything else in its .then.`,
      );
    });
  }

  /** Stops the table's own checks: the test is over. */
  close(): void {
    for (const watch of this.watches) clearTimeout(watch);
    this.stopTimers();
  }

  private stopTimers(): void {
    for (const timer of this.timers.values()) if (timer.handle) clearTimeout(timer.handle);
    this.timers.clear();
  }

  /** Whether this copy is over its messages for the second — told once, the rest dropped. */
  private flooding(id: string): boolean {
    const second = Math.floor(this.now() / 1000);
    const last = this.sent.get(id);
    const sent = last?.second === second ? last : { second, count: 0, told: false };
    sent.count += 1;
    this.sent.set(id, sent);
    if (sent.count <= MESSAGES_PER_SECOND) return false;
    if (!sent.told) {
      sent.told = true;
      this.problem(
        id,
        `the module sent more than ${MESSAGES_PER_SECOND} messages in a second; the rest were dropped. Send a view or an input when something changes, not in a loop.`,
      );
    }
    return true;
  }

  private watch(ms: number, check: () => void): void {
    this.watches.push(setTimeout(check, ms));
  }

  private problem(copy: string, reason: string): void {
    this.onEvent({ kind: 'refused', copy, reason });
  }

  /** Hears every change to what the game draws around the stage; returns how to stop. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.screenListeners.add(listener);
    return () => this.screenListeners.delete(listener);
  };

  /** What the game draws around the stage now — the same object until it changes. */
  readonly currentScreen = (): TableScreen => this.screen;

  private setScreen(change: Partial<TableScreen>): void {
    this.screen = { ...this.screen, ...change };
    for (const listener of this.screenListeners) listener();
  }

  /** A player's or the host's use of one of the game's controls, carried to the brain only
   *  when the brain has that control switched on for them. */
  use(from: ControlUse['from'], control: ControlUse['control'], value?: string | number): void {
    const { controls } = this.screen;
    const allowed =
      from.role === 'host'
        ? controls.host.some((on) => HOST_USES[on].includes(control))
        : from.seat !== null && seatControls(controls, from.seat).some((on) => on === control);
    if (!allowed || this.finished) return;
    if (control === 'answer' && from.seat !== null && typeof value === 'string') {
      this.setScreen({ answers: { ...this.screen.answers, [from.seat]: value } });
    }
    // A judged or passed answer is done with: the next question starts with nothing typed.
    if (control === 'right' || control === 'wrong' || control === 'pass') {
      this.setScreen({ answers: {} });
    }
    this.toBrain({ t: 'control', from, control, ...(value === undefined ? {} : { value }) });
  }

  /** A player's buzzer. In the test the first press wins: every copy is in this one browser,
   *  at one clock. */
  press(seat: number): void {
    if (!this.screen.race?.includes(seat)) return;
    this.setScreen({ race: null });
    this.broadcast({ t: 'race', open: false, winner: seat });
  }

  disconnect(id: string): void {
    this.copies.delete(id);
  }

  /** What one copy sent, checked as the game will (`readFromModule`) and acted on only when
   *  that copy may send it. */
  receive(id: string, raw: unknown): void {
    const copy = this.copies.get(id);
    if (!copy || this.flooding(id)) return;
    const message = readFromModule(raw);
    if (!message) {
      this.problem(id, 'a message the game does not take');
      return;
    }
    if (!copy.viewer.brain && BRAIN_ONLY_MESSAGES.has(message.t)) {
      this.problem(id, `«${message.t}» is the brain's alone`);
      return;
    }
    // The map pairs each type with its own message; TypeScript can't follow that pairing
    // through an indexed call, so the lookup widens it once here.
    const handler = this.handlers[message.t] as Handler<FromModule['t']>;
    handler(id, copy, message);
  }

  /** What the table does with each message a copy may send. */
  private readonly handlers: { [Type in FromModule['t']]: Handler<Type> } = {
    ready: (id, copy) => {
      this.ready.add(id);
      copy.post(this.initFor(copy.viewer));
      if (copy.viewer.brain) this.watchFirstView(id);
    },
    save: (_id, _copy, message) => {
      this.state = message.state;
    },
    show: (_id, _copy, message) => {
      this.shown = true;
      this.views = message.views;
      for (const other of this.copies.values()) {
        if (!other.viewer.brain) other.post({ t: 'view', view: this.viewOf(other.viewer) });
      }
    },
    input: (_id, copy, message) => {
      const { role, seat } = copy.viewer;
      if (role === 'watcher') return;
      this.toBrain({ t: 'input', from: { role, seat }, data: message.data });
    },
    timer: (_id, _copy, message) => this.timer(message.action, message.name, message.ms ?? 0),
    race: (_id, _copy, message) => {
      this.setScreen({ race: message.action === 'open' ? (message.seats ?? this.seats()) : null });
    },
    controls: (_id, _copy, message) => this.setScreen({ controls: message.controls }),
    // Media plays through the game's own player, which the test table doesn't have yet.
    media: () => {},
    finish: (_id, _copy, message) => this.finish(message),
  };

  private watchFirstView(id: string): void {
    this.watch(READY_MS, () => {
      if (this.shown || this.finished) return;
      this.problem(
        id,
        `the brain (the host's copy) never called game.show(…) within ${READY_MS / 1000} seconds of starting. Show every screen its first view as soon as the module starts.`,
      );
    });
  }

  /** The host's «Завершити»: the brain is asked to finish now, and has 3 seconds (§6.7). */
  requestEnd(): void {
    if (this.finished) return;
    this.toBrain({ t: 'endRequested' });
    this.watch(END_MS, () => {
      if (this.finished) return;
      // A brain that doesn't answer ends with nothing proposed: the host scores by hand (§2).
      this.close();
      this.finished = true;
      this.setScreen({ controls: NO_CONTROLS, race: null, proposal: { scores: [], summary: '' } });
      this.problem(
        'brain',
        `the module did not call game.finish(…) within ${END_MS / 1000} seconds of the host's «end». Listen with game.onEndRequested(…) and finish at once with what the players have so far.`,
      );
    });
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
      this.problem('brain', problem);
      return;
    }
    this.stopTimers();
    this.finished = true;
    const scores = result.scores.map(({ seat, delta, note }) => ({
      seat,
      delta,
      ...(note === undefined ? {} : { note }),
    }));
    this.setScreen({
      controls: NO_CONTROLS,
      race: null,
      proposal: { scores, summary: result.summary },
    });
    this.onEvent({ kind: 'result', scores, summary: result.summary });
  }
}
