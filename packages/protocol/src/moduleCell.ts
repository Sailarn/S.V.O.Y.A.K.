import { z } from 'zod';
import { FromModule, ToModule } from './moduleBridge.ts';
import type { ModuleControls } from './moduleControls.ts';
import { JudgeMultiplierStep } from './playMessages.ts';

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
  verdictSound: true,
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

/** What a module plays (D-158): one of its assets or one of the pack's audio files, from a
 *  point, to one or its end, once or over and over — every screen it is for playing it in
 *  step, as the game's own clips are (D-88). */
export interface ModuleMedia {
  source: { asset: string } | { file: string };
  fromMs: number;
  toMs: number | null;
  loop: boolean;
  /** Who hears it: everyone, the host, or one seat. */
  for: 'all' | 'host' | number;
  /** Server time it started playing from `fromMs`, moved on by the length of any pause. */
  startedAt: number;
  /** Server time a game pause stopped it; null while it plays. */
  pausedAt: number | null;
}

/** A module's short sound (`media.cue`), played once over its media on the screens it is for.
 *  `at`, the server time it was asked for, tells one cue from the next. */
export interface ModuleCue {
  asset: string;
  for: 'all' | 'host' | number;
  at: number;
}

/** The brain's `cue` message as the screens get it. */
export function cuePlayed(message: FromModule, now: number): ModuleCue | undefined {
  if (message.t !== 'cue') return undefined;
  return { asset: message.name, for: message.for ?? 'all', at: now };
}

/** What the brain's `media` message plays from `now`: the asset or pack file it names — or
 *  nothing, for a stop or a play that names neither. */
export function mediaPlayed(message: FromModule, now: number): ModuleMedia | undefined {
  if (message.t !== 'media' || message.action === 'stop') return undefined;
  const source = message.file
    ? { file: message.file }
    : message.name
      ? { asset: message.name }
      : null;
  if (!source) return undefined;
  return {
    source,
    fromMs: message.fromMs ?? 0,
    toMs: message.toMs ?? null,
    loop: message.loop ?? false,
    for: message.for ?? 'all',
    startedAt: now,
    pausedAt: null,
  };
}

/** Whether a screen hears the module's media or cue: everyone does what is for all; the host what is
 *  for the host; a seat what is for it. */
export function hearsMedia(
  media: Pick<ModuleMedia, 'for'>,
  viewer: { host: boolean; seat: number | null },
): boolean {
  if (media.for === 'all') return true;
  return viewer.host ? media.for === 'host' : media.for === viewer.seat;
}

/** Where a module's media stands, in seconds into its file, at `now` on the server's clock —
 *  round again from `fromMs` once a looping one reaches its end (`toMs`, or the file's
 *  `durationSeconds` when it has none). */
export function moduleMediaPosition(
  media: ModuleMedia,
  now: number,
  durationSeconds: number,
): number {
  const from = media.fromMs / 1000;
  const end = media.toMs === null ? durationSeconds : Math.min(media.toMs / 1000, durationSeconds);
  const played = Math.max(0, (media.pausedAt ?? now) - media.startedAt) / 1000;
  const span = end - from;
  if (!media.loop || !Number.isFinite(span) || span <= 0) return from + played;
  return from + (played % span);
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
  /** Seats that passed the whole question (D-227): their buzzer says so, for as long as the
   *  module leaves them out of its races. */
  passedAll?: number[];
  /** What each seat last typed in the game's answer field — the host's only. */
  answers?: Record<number, string>;
  timers: Record<string, ModuleTimer>;
  /** What the module is playing, for the screens it is for; absent when nothing is. */
  media?: ModuleMedia;
  /** The module's last short sound, for the screens it is for. */
  cue?: ModuleCue;
  /** Once the module has finished: its result, for the host to accept or decline. */
  proposal: ModuleProposal | null;
}

/** The host's copy, the brain, says something: saved state, views, controls, timers, the
 *  buzzer, media, its result. Host only. */
export const ModuleOut = z.object({ t: z.literal('module_out'), message: FromModule });

/** A player or the host uses one of the game's controls the module switched on. */
export const ModuleUse = z.object({
  t: z.literal('module_use'),
  control: z.enum(['answer', 'pass', 'passAll', 'choose', 'right', 'wrong', 'next']),
  value: z.union([z.string().max(200), z.number().int()]).optional(),
  /** The host's multiplier on a verdict, where the module switched the choice on. */
  multiplier: JudgeMultiplierStep.optional(),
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
/** One use of a control, as a screen makes it: the message without its tag. */
export type ControlChoice = Omit<ModuleUse, 't'>;
export type ModulePress = z.infer<typeof ModulePress>;
export type ModuleInput = z.infer<typeof ModuleInput>;
export type ModuleEnd = z.infer<typeof ModuleEnd>;
export type ModuleSettle = z.infer<typeof ModuleSettle>;
export type ModuleIn = z.infer<typeof ModuleIn>;
