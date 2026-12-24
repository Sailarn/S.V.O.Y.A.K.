import {
  BRAIN_ONLY_MESSAGES,
  type ControlChoice,
  type ControlUse,
  checkFromModule,
  controlAllowed,
  controlMessage,
  cuePlayed,
  FRAME_BUDGET,
  type FromModule,
  type ModuleProposal,
  type ModuleViewer,
  mediaPlayed,
  messageBudget,
  resultProblem,
  type ToModule,
} from '@svoyak/protocol';
import { END_MS, READY_MS, TABLE_PROBLEMS } from '@/lib/modules/tableProblems';
import { ENDED_SCREEN, ScreenStore } from '@/lib/modules/tableScreen';
import { TableTimers } from '@/lib/modules/tableTimers';
import type { TableCell, TableCopy, TableEvent, TableScreen } from '@/lib/modules/tableTypes';
import { initFor, type TableViews, viewOf } from '@/lib/modules/tableViews';

// The game's side of the bridge, all in one browser (docs/03-modules.md §4, §9): «Тест модуля»
// runs every copy of a module side by side — the host's (the brain), the players', a watcher's —
// and this is what stands between them, as the server will in a game: it hands each copy its
// start, carries the brain's views out and the others' inputs in, keeps the brain's state for
// a reload, runs the timers and the buzzer, and checks the result.
//
// It stays one class past the usual length on purpose: every rule of the bridge a copy can
// break is checked in `receive` and its handlers, and reading them apart would hide which
// copy may send what.

type Handler<Type extends FromModule['t']> = (
  id: string,
  copy: TableCopy,
  message: Extract<FromModule, { t: Type }>,
) => void;

export class LocalTable {
  private readonly copies = new Map<string, TableCopy & { allowed: () => boolean }>();
  private readonly timers: TableTimers;
  private state: unknown;
  private views: TableViews = {};
  private readonly screens = new ScreenStore();
  private readonly ready = new Set<string>();
  /** The copies told they sent too much: each is told once. */
  private readonly flooded = new Set<string>();
  /** The errors the author has been told of: each once, whichever copy threw it. */
  private readonly thrown = new Set<string>();
  private shown = false;
  private finished = false;
  private readonly watches: ReturnType<typeof setTimeout>[] = [];

  constructor(
    private readonly cell: TableCell,
    private readonly onEvent: (event: TableEvent) => void,
    private readonly now: () => number = Date.now,
  ) {
    this.timers = new TableTimers(now, {
      changed: (name, remainingMs, running) =>
        this.broadcast({ t: 'timer', name, remainingMs, running }),
      ranOut: (name) => this.toBrain({ t: 'timeUp', name }),
    });
  }

  /** A copy's frame is up; it says `ready` before anything reaches it — within 5 seconds, or
   *  the author is told (§9), and a brain shows its first view within 5 seconds of that. */
  connect(id: string, viewer: ModuleViewer, post: (message: ToModule) => void): void {
    this.copies.set(id, { viewer, post, allowed: messageBudget(FRAME_BUDGET, this.now) });
    this.watch(READY_MS, () => {
      if (this.copies.has(id) && !this.ready.has(id)) this.problem(id, TABLE_PROBLEMS.neverReady);
    });
  }

  /** Stops the table's own checks: the test is over. */
  close(): void {
    for (const watch of this.watches) clearTimeout(watch);
    this.timers.stopAll();
  }

  /** Hears every change to what the game draws around the stage; returns how to stop. */
  readonly subscribe = this.screens.subscribe;

  /** What the game draws around the stage now — the same object until it changes. */
  readonly currentScreen = this.screens.current;

  private get screen(): TableScreen {
    return this.screens.current();
  }

  /** A player's or the host's use of one of the game's controls, carried to the brain only
   *  when the brain has that control switched on for them. */
  use(from: ControlUse['from'], choice: ControlChoice): void {
    const { control, value } = choice;
    if (!controlAllowed(this.screen.controls, from, control) || this.finished) return;
    if (control === 'answer' && from.seat !== null && typeof value === 'string') {
      this.setScreen({ answers: { ...this.screen.answers, [from.seat]: value } });
    }
    if (control === 'passAll' && from.seat !== null) {
      this.setScreen({ passedAll: [...this.screen.passedAll, from.seat] });
    }
    // A judged or passed answer is done with: the next question starts with nothing typed.
    if (['right', 'wrong', 'pass', 'passAll'].includes(control)) {
      this.setScreen({ answers: {} });
    }
    this.toBrain(controlMessage(this.screen.controls, from, choice));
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

  /** What one copy sent, checked as the game will (`checkFromModule`) and acted on only when
   *  that copy may send it — and only within its budget, past which the author is told once. */
  receive(id: string, raw: unknown): void {
    const copy = this.copies.get(id);
    if (!copy) return;
    if (!copy.allowed()) {
      if (!this.flooded.has(id)) this.problem(id, TABLE_PROBLEMS.flood(FRAME_BUDGET));
      this.flooded.add(id);
      return;
    }
    const read = checkFromModule(raw);
    if (!read.ok) {
      this.problem(id, read.refusal);
      return;
    }
    const { message } = read;
    if (!copy.viewer.brain && BRAIN_ONLY_MESSAGES.has(message.t)) {
      this.problem(id, TABLE_PROBLEMS.brainOnly(message.t));
      return;
    }
    // The map pairs each type with its own message; TypeScript can't follow that pairing
    // through an indexed call, so the lookup widens it once here.
    const handler = this.handlers[message.t] as Handler<FromModule['t']>;
    handler(id, copy, message);
  }

  /** What the module played, once only, reached its end on the screen looked through: the
   *  brain hears it, as it would from the host's screen in a game. */
  mediaEnded(): void {
    if (this.screen.media && !this.finished) this.toBrain({ t: 'mediaEnd' });
  }

  /** The host's «Завершити»: the brain is asked to finish now, and has 3 seconds (§6.7). */
  requestEnd(): void {
    if (this.finished) return;
    this.toBrain({ t: 'endRequested' });
    this.watch(END_MS, () => {
      if (this.finished) return;
      // A brain that doesn't answer ends with nothing proposed: the host scores by hand (§2).
      this.close();
      this.end({ scores: [], summary: '' });
      this.problem('brain', TABLE_PROBLEMS.neverFinished);
    });
  }

  /** What the table does with each message a copy may send. */
  private readonly handlers: { [Type in FromModule['t']]: Handler<Type> } = {
    ready: (id, copy) => {
      this.ready.add(id);
      copy.post(initFor(this.cell, copy.viewer, { state: this.state, views: this.views }));
      if (copy.viewer.brain) this.watchFirstView(id);
    },
    save: (_id, _copy, message) => {
      this.state = message.state;
    },
    show: (_id, _copy, message) => {
      this.shown = true;
      this.views = message.views;
      for (const other of this.copies.values()) {
        if (!other.viewer.brain) other.post({ t: 'view', view: viewOf(this.views, other.viewer) });
      }
    },
    input: (_id, copy, message) => {
      const { role, seat } = copy.viewer;
      if (role === 'watcher') return;
      this.toBrain({ t: 'input', from: { role, seat }, data: message.data });
    },
    timer: (_id, _copy, message) => this.timers.act(message.action, message.name, message.ms ?? 0),
    race: (_id, _copy, message) => {
      this.setScreen({ race: message.action === 'open' ? (message.seats ?? this.seats()) : null });
    },
    controls: (_id, _copy, message) => this.setScreen({ controls: message.controls }),
    // The test table has its own reload for a copy that hangs; it doesn't ask.
    pong: () => {},
    media: (_id, _copy, message) =>
      this.setScreen({ media: mediaPlayed(message, this.now()) ?? null }),
    cue: (_id, _copy, message) => this.setScreen({ cue: cuePlayed(message, this.now()) ?? null }),
    finish: (_id, _copy, message) => this.finish(message),
    // Every copy runs the same code, so one slip usually throws in all of them: the author is
    // told it once.
    error: (id, _copy, message) => {
      const reason = TABLE_PROBLEMS.threw(message);
      if (this.thrown.has(reason)) return;
      this.thrown.add(reason);
      this.onEvent({ kind: 'threw', copy: id, reason });
    },
  };

  private watch(ms: number, check: () => void): void {
    this.watches.push(setTimeout(check, ms));
  }

  private watchFirstView(id: string): void {
    this.watch(READY_MS, () => {
      if (!this.shown && !this.finished) this.problem(id, TABLE_PROBLEMS.neverShown);
    });
  }

  private problem(copy: string, reason: string): void {
    this.onEvent({ kind: 'refused', copy, reason });
  }

  private setScreen(change: Partial<TableScreen>): void {
    this.screens.change(change);
  }

  private seats(): number[] {
    return this.cell.players.map((player) => player.seat);
  }

  private toBrain(message: ToModule): void {
    for (const copy of this.copies.values()) if (copy.viewer.brain) copy.post(message);
  }

  private broadcast(message: ToModule): void {
    for (const copy of this.copies.values()) copy.post(message);
  }

  private end(proposal: ModuleProposal): void {
    this.finished = true;
    this.setScreen({ ...ENDED_SCREEN, proposal });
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
    this.timers.stopAll();
    const scores = result.scores.map(({ seat, delta, note }) => ({
      seat,
      delta,
      ...(note === undefined ? {} : { note }),
    }));
    this.end({ scores, summary: result.summary });
    this.onEvent({ kind: 'result', scores, summary: result.summary });
  }
}
