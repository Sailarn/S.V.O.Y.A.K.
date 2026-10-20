import { z } from 'zod';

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

/** Any JSON value — a view, a state, an input — whose size is checked separately. */
const Json: z.ZodType<unknown> = z.unknown();

const TimerName = z.string().regex(/^[a-z][a-z0-9-]{0,31}$/);
const AssetName = z.string().regex(/^[a-z][a-z0-9-]*$/);
const Audience = z.union([z.literal('all'), z.literal('host'), z.number().int()]);
/** A file of the pack's own `Audio/`, by its name — one the cell's content or settings name,
 *  the pack author having chosen it in the cell's form. */
const PackAudio = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[^/\\]+$/);

/** The game's own controls a module may switch on for a player (D-155): the answer field,
 *  «Пас», and choosing another player. The buzzer is the race's (`race.open`). */
export const PlayerControl = z.enum(['answer', 'pass', 'choose']);
export type PlayerControl = z.infer<typeof PlayerControl>;

/** The game's own controls a module may switch on for the host: the verdict (✓ / ✗) and
 *  «Далі». «Завершити модуль» is always there. */
export const HostControl = z.enum(['verdict', 'next']);
export type HostControl = z.infer<typeof HostControl>;

/** Which of the game's controls are on, and who holds the floor (D-155): the module paints
 *  the stage, the game draws everything anybody touches. */
export const ModuleControls = z.object({
  /** The seat answering now, marked on the seats strip as in any question. */
  answering: z.number().int().nullable().default(null),
  /** The answer, for the host to go by — shown in the host's panel, as any question's is, and
   *  never to anybody else. */
  hostAnswer: z.string().max(500).nullable().default(null),
  host: z.array(HostControl).default([]),
  /** Every player's controls, unless their seat has its own in `seats`. */
  all: z.array(PlayerControl).default([]),
  seats: z.record(z.string().regex(/^\d+$/), z.array(PlayerControl)).default({}),
});
export type ModuleControls = z.infer<typeof ModuleControls>;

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
    /** …or one of the pack's audio files. */
    file: PackAudio.optional(),
    fromMs: z.number().int().min(0).optional(),
    toMs: z.number().int().min(0).optional(),
    /** Played over and over until it is stopped: music under a set. */
    loop: z.boolean().optional(),
    for: Audience.optional(),
  }),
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
  }),
  z.object({ t: z.literal('controls'), controls: ModuleControls }),
  // Every copy that may send (a seated player, the host): a tap or a drag inside the stage the
  // module painted — the only input a module draws itself (D-155).
  z.object({ t: z.literal('input'), data: Json }),
]);
export type FromModule = z.infer<typeof FromModule>;

/** The messages only the brain may send: the others draw and ask, never decide. */
export const BRAIN_ONLY_MESSAGES: ReadonlySet<FromModule['t']> = new Set([
  'save',
  'show',
  'timer',
  'race',
  'media',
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
    control: z.enum(['answer', 'pass', 'choose', 'right', 'wrong', 'next']),
    /** The answer typed, or the seat chosen. */
    value: z.union([z.string(), z.number()]).optional(),
  }),
  z.object({ t: z.literal('timeUp'), name: TimerName }),
  z.object({ t: z.literal('race'), open: z.boolean(), winner: z.number().int().nullable() }),
  z.object({ t: z.literal('pause'), paused: z.boolean() }),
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

/** Reads one message a frame sent, as the game will: its shape, then its weight. Null for
 *  anything the game does not take — dropped, never acted on. */
export function readFromModule(raw: unknown): FromModule | null {
  const parsed = FromModule.safeParse(raw);
  if (!parsed.success) return null;
  const message = parsed.data;
  if (message.t === 'save' && jsonBytes(message.state) > MODULE_STATE_MAX_BYTES) return null;
  if (message.t === 'input' && jsonBytes(message.data) > MODULE_INPUT_MAX_BYTES) return null;
  if (message.t === 'show') {
    const { host, all, seats = {} } = message.views;
    const views = [host, all, ...Object.values(seats)];
    if (views.some((view) => jsonBytes(view) > MODULE_VIEW_MAX_BYTES)) return null;
  }
  return message;
}

/** Which host control each use belongs to. */
const HOST_USES: Record<HostControl, ControlUse['control'][]> = {
  verdict: ['right', 'wrong'],
  next: ['next'],
};

/** A seat's own controls, or everyone's. */
export function seatControls(controls: ModuleControls, seat: number): PlayerControl[] {
  return controls.seats[String(seat)] ?? controls.all;
}

/** Whether a use reaches the brain: only when the brain has that control on for whoever
 *  used it (D-155). */
export function controlAllowed(
  controls: ModuleControls,
  from: ControlUse['from'],
  control: ControlUse['control'],
): boolean {
  if (from.role === 'host') return controls.host.some((on) => HOST_USES[on].includes(control));
  return from.seat !== null && seatControls(controls, from.seat).some((on) => on === control);
}
