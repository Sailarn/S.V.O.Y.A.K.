import { z } from 'zod';
import { FromModule, type ModuleControls, ToModule } from './moduleBridge.ts';

// A module cell in a real game (D-153, D-155): the server holds what the host's copy — the
// brain — decides, carries it to everyone else, runs the timers and the buzzer, and checks
// every use of the game's controls before the brain hears of it.

/** No control on: the game draws nothing around the stage. */
export const NO_MODULE_CONTROLS: ModuleControls = {
  answering: null,
  hostAnswer: null,
  host: [],
  all: [],
  seats: {},
};

/** A module's proposed result, for the host to accept or decline. */
export interface ModuleProposal {
  scores: { seat: number; delta: number; note?: string }[];
  summary: string;
}

/** One of the module's timers, as the server runs it. */
export interface ModuleTimer {
  remainingMs: number;
  /** Server time it last started running; null while it is paused. */
  runningSince: number | null;
}

/** A module cell while it is open. The server keeps it whole; each screen gets what it may see
 *  (`privateTo`): the brain's content, saved state and the typed answers reach the host only;
 *  every other screen gets its own `view`. */
export interface OpenModule {
  /** `<id>@<version>`: its files are the pack's `modules/<ref>/`. */
  ref: string;
  settings: unknown;
  /** The host's copy only. */
  content?: unknown;
  /** The brain's last saved state — the host's copy only. */
  saved?: unknown;
  /** Every view the brain published — the server's only; screens get `view`. */
  views?: { host?: unknown; all?: unknown; seats?: Record<string, unknown> };
  /** This screen's view. */
  view?: unknown;
  controls: ModuleControls;
  /** The seats the buzzer is open for, while a race is open. */
  race: number[] | null;
  /** What each seat last typed in the game's answer field — the host's only. */
  answers?: Record<number, string>;
  timers: Record<string, ModuleTimer>;
  /** Once the module has finished: its result, for the host to accept or decline. */
  proposal: ModuleProposal | null;
}

/** The host's copy, the brain, says something: saved state, views, controls, timers, the
 *  buzzer, media, its result. Host only. */
export const ModuleOut = z.object({ t: z.literal('module_out'), message: FromModule });

/** A player or the host uses one of the game's controls the module switched on. */
export const ModuleUse = z.object({
  t: z.literal('module_use'),
  control: z.enum(['answer', 'pass', 'choose', 'right', 'wrong', 'next']),
  value: z.union([z.string().max(200), z.number().int()]).optional(),
});

/** A player's press of the game's buzzer, during a module's race. */
export const ModulePress = z.object({ t: z.literal('module_press') });

/** A tap or a drag inside the stage a module painted — to the brain. */
export const ModuleInput = z.object({ t: z.literal('module_input'), data: z.unknown() });

/** The host's «Завершити модуль»: the brain is asked to finish within 3 seconds. Host only. */
export const ModuleEnd = z.object({ t: z.literal('module_end') });

/** The host accepts the module's proposal — the scores move — or declines it. Host only. */
export const ModuleSettle = z.object({ t: z.literal('module_settle'), accept: z.boolean() });

/** To the host's copy, the brain: what the game tells it — a control used, the buzzer's
 *  winner, a timer run out, the host's «end». */
export const ModuleIn = z.object({ t: z.literal('module_in'), message: ToModule });

export type ModuleOut = z.infer<typeof ModuleOut>;
export type ModuleUse = z.infer<typeof ModuleUse>;
export type ModulePress = z.infer<typeof ModulePress>;
export type ModuleInput = z.infer<typeof ModuleInput>;
export type ModuleEnd = z.infer<typeof ModuleEnd>;
export type ModuleSettle = z.infer<typeof ModuleSettle>;
export type ModuleIn = z.infer<typeof ModuleIn>;
