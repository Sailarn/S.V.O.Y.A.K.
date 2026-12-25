import { z } from 'zod';
import { ModuleRecap, PackFileName } from './finishedQuestion.ts';
import { ModuleControls } from './moduleControls.ts';

// The messages between a module's frame and the game (docs/03-modules.md §4, §6): the frame's
// only way out. The game's injected script turns `game.*` calls into these and back; both sides
// check every one against these schemas and these sizes, so a module can't send what the game
// does not expect, nor more of it.

/** The most a view may weigh, as JSON — a screen's worth of state, not a pack (§5). */
export const MODULE_VIEW_MAX_BYTES = 32 * 1024;
/** The most the brain's saved state may weigh. */
export const MODULE_STATE_MAX_BYTES = 256 * 1024;
/** The most one input may weigh: an answer, a tap. */
export const MODULE_INPUT_MAX_BYTES = 4 * 1024;
/** The longest error the bridge reports, and where it happened: a line, not a stack. */
export const MODULE_ERROR_MAX_CHARS = 300;

/** Any JSON value — a view, a state, an input — whose size is checked separately. */
const Json: z.ZodType<unknown> = z.unknown();

const TimerName = z.string().regex(/^[a-z][a-z0-9-]{0,31}$/);
const AssetName = z.string().regex(/^[a-z][a-z0-9-]*$/);
const Audience = z.union([z.literal('all'), z.literal('host'), z.number().int()]);

/** What a module's frame may send the game. */
export const FromModule = z.discriminatedUnion('t', [
  z.object({ t: z.literal('ready') }),
  // The bridge itself, never the module: the answer to the game's `ping`, while the frame's
  // page still runs (D-154).
  z.object({ t: z.literal('pong') }),
  // The brain only:
  z.object({ t: z.literal('save'), state: Json }),
  z.object({
    t: z.literal('show'),
    views: z.object({
      host: Json.optional(),
      all: Json.optional(),
      seats: z.record(z.string().regex(/^\d+$/), Json).optional(),
    }),
  }),
  z.object({
    t: z.literal('timer'),
    action: z.enum(['start', 'pause', 'resume', 'stop']),
    name: TimerName,
    ms: z
      .number()
      .int()
      .min(0)
      .max(30 * 60 * 1000)
      .optional(),
  }),
  z.object({
    t: z.literal('race'),
    action: z.enum(['open', 'close']),
    seats: z.array(z.number().int()).optional(),
  }),
  z.object({
    t: z.literal('media'),
    action: z.enum(['play', 'stop']),
    /** One of the module's own assets… */
    name: AssetName.optional(),
    /** …or a file of the pack's own `Audio/` — one the cell's content or settings name, the
     *  pack author having chosen it in the cell's form. */
    file: PackFileName.optional(),
    fromMs: z.number().int().min(0).optional(),
    toMs: z.number().int().min(0).optional(),
    /** Played over and over until it is stopped: music under a set. */
    loop: z.boolean().optional(),
    for: Audience.optional(),
  }),
  // A short sound of its own, once, over whatever it plays: a right answer's ding under a set's
  // music. Not kept in step — heard as it comes, on the screens it is for.
  z.object({ t: z.literal('cue'), name: AssetName, for: Audience.optional() }),
  z.object({
    t: z.literal('finish'),
    scores: z
      .array(
        z.object({
          seat: z.number().int(),
          delta: z.number().int(),
          note: z.string().max(60).optional(),
        }),
      )
      .max(20),
    summary: z.string().max(200),
    /** What was played, line by line, for looking at the cell once it is over (D-240). An extra:
     *  one that cannot be read is dropped, and never costs the result. */
    recap: ModuleRecap.optional().catch(undefined),
  }),
  z.object({ t: z.literal('controls'), controls: ModuleControls }),
  // Every copy that may send (a seated player, the host): a tap or a drag inside the stage the
  // module painted — the only input a module draws itself (D-155).
  z.object({ t: z.literal('input'), data: Json }),
  // The bridge itself, from any copy: the module's own code threw — what, and where in which of
  // its files, for the test table to tell the author. A game ignores it.
  z.object({
    t: z.literal('error'),
    message: z.string().max(MODULE_ERROR_MAX_CHARS),
    at: z.string().max(MODULE_ERROR_MAX_CHARS).optional(),
  }),
]);
export type FromModule = z.infer<typeof FromModule>;

/** The messages only the brain may send: the others draw and ask, never decide. */
export const BRAIN_ONLY_MESSAGES: ReadonlySet<FromModule['t']> = new Set([
  'save',
  'show',
  'timer',
  'race',
  'media',
  'cue',
  'controls',
  'finish',
]);

/** Who a copy is, as the game tells it on `init`. */
export const ModuleViewer = z.object({
  role: z.enum(['host', 'player', 'watcher']),
  seat: z.number().int().nullable(),
  brain: z.boolean(),
});
export type ModuleViewer = z.infer<typeof ModuleViewer>;

/** What the game sends a module's frame. */
export const ToModule = z.discriminatedUnion('t', [
  z.object({
    t: z.literal('init'),
    api: z.number().int(),
    me: ModuleViewer,
    players: z.array(
      z.object({ seat: z.number().int(), name: z.string(), pic: z.string().nullable() }),
    ),
    picker: z.number().int().nullable(),
    price: z.number().int(),
    settings: Json,
    language: z.enum(['uk', 'ru', 'en']),
    /** The cell's content — to the brain only. */
    content: Json.optional(),
    /** The brain's last saved state, when it resumes. */
    saved: Json.optional(),
    /** The view for this copy, when it is not the brain and one was shown. */
    view: Json.optional(),
    /** The asset names, as URLs the frame may load. */
    assets: z.record(z.string(), z.string()),
  }),
  z.object({ t: z.literal('view'), view: Json }),
  z.object({
    t: z.literal('input'),
    from: z.object({ role: z.enum(['host', 'player']), seat: z.number().int().nullable() }),
    data: Json,
  }),
  z.object({
    t: z.literal('timer'),
    name: TimerName,
    remainingMs: z.number(),
    running: z.boolean(),
  }),
  /** One of the game's controls was used — to the brain. */
  z.object({
    t: z.literal('control'),
    from: z.object({ role: z.enum(['host', 'player']), seat: z.number().int().nullable() }),
    control: z.enum(['answer', 'pass', 'passAll', 'choose', 'right', 'wrong', 'next']),
    /** The answer typed, or the seat chosen. */
    value: z.union([z.string(), z.number()]).optional(),
    /** The host's multiplier on a verdict — 0.5, 1 or 2 — where the module switched the
     *  choice on (`host: ['verdict', 'multiplier']`). */
    multiplier: z.number().optional(),
  }),
  z.object({ t: z.literal('timeUp'), name: TimerName }),
  z.object({ t: z.literal('race'), open: z.boolean(), winner: z.number().int().nullable() }),
  z.object({ t: z.literal('pause'), paused: z.boolean() }),
  /** The game is paused, or runs again: every copy's own time stops, or carries on (D-184). */
  z.object({ t: z.literal('freeze'), frozen: z.boolean() }),
  z.object({ t: z.literal('endRequested') }),
  /** What the module played, once only, has reached its end — to the brain. */
  z.object({ t: z.literal('mediaEnd') }),
  z.object({ t: z.literal('clock'), now: z.number() }),
  /** Is the frame's page still running? The bridge answers `pong` (D-154). */
  z.object({ t: z.literal('ping') }),
]);
export type ToModule = z.infer<typeof ToModule>;
export type ControlUse = Extract<ToModule, { t: 'control' }>;

/** How much a JSON value weighs, as the bridge sends it. */
export function jsonBytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value ?? null)).length;
}

/** The `game.*` call each message comes from, for telling the author which one was refused. */
const CALL_OF: Record<string, string> = {
  ready: 'svoyak.ready()',
  save: 'game.save(…)',
  show: 'game.show(…)',
  timer: 'game.timer',
  race: 'game.race',
  media: 'game.media',
  finish: 'game.finish(…)',
  controls: 'game.controls(…)',
  input: 'game.input(…)',
};

const KILOBYTE = 1024;

/** One message a frame sent, as the game takes it — or why it won't, said for the chat that
 *  wrote the module. */
export type ModuleMessageRead = { ok: true; message: FromModule } | { ok: false; refusal: string };

/** Checks one message a frame sent, as the game will: its shape, then its weight. */
export function checkFromModule(raw: unknown): ModuleMessageRead {
  const refused = (refusal: string): ModuleMessageRead => ({ ok: false, refusal });
  const parsed = FromModule.safeParse(raw);
  if (!parsed.success) {
    const type = (raw as { t?: unknown } | null)?.t;
    const call = (typeof type === 'string' && CALL_OF[type]) || 'a call';
    const [issue] = parsed.error.issues;
    const field = issue?.path.join('.');
    return refused(
      `${call} was refused: ${field ? `${field} — ` : ''}${issue?.message ?? 'not what the API takes'}. Call it exactly as the API in the prompt shows.`,
    );
  }
  const message = parsed.data;
  const tooBig = (what: string, limit: number) =>
    `${what} is over ${limit / KILOBYTE} KB and was refused. Keep it smaller: only what the screen needs.`;
  if (message.t === 'save' && jsonBytes(message.state) > MODULE_STATE_MAX_BYTES) {
    return refused(tooBig('The state given to game.save(…)', MODULE_STATE_MAX_BYTES));
  }
  if (message.t === 'input' && jsonBytes(message.data) > MODULE_INPUT_MAX_BYTES) {
    return refused(tooBig('An input given to game.input(…)', MODULE_INPUT_MAX_BYTES));
  }
  if (message.t === 'show') {
    const { host, all, seats = {} } = message.views;
    const views = [host, all, ...Object.values(seats)];
    if (views.some((view) => jsonBytes(view) > MODULE_VIEW_MAX_BYTES)) {
      return refused(tooBig('A view given to game.show(…)', MODULE_VIEW_MAX_BYTES));
    }
  }
  return { ok: true, message };
}

/** Reads one message a frame sent, as the game will: its shape, then its weight. Null for
 *  anything the game does not take (`checkFromModule` says why) — dropped, never acted on. */
export function readFromModule(raw: unknown): FromModule | null {
  const read = checkFromModule(raw);
  return read.ok ? read.message : null;
}
