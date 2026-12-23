import { z } from 'zod';
import type { ControlUse } from './moduleBridge.ts';
import type { ControlChoice } from './moduleCell.ts';

// The game's own controls a module switches on and off (D-155): who may use what, checked
// before the brain hears of any use.

/** The game's own controls a module may switch on for a player (D-155): the answer field,
 *  «Пас» (on this step), «Pass the whole question» (`passAll`: out of the rest of the cell,
 *  with nothing lost), and choosing another player. The buzzer is the race's (`race.open`). */
export const PlayerControl = z.enum(['answer', 'pass', 'passAll', 'choose']);
export type PlayerControl = z.infer<typeof PlayerControl>;

/** The game's own controls a module may switch on for the host: the verdict (✓ / ✗), the
 *  verdict's multiplier (0.5× / 1× / 2×, as on any question) and «Далі». «Завершити модуль» is
 *  always there. */
export const HostControl = z.enum(['verdict', 'multiplier', 'next']);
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
  /** Whether the host's ✓ / ✗ sounds as on any question; off for a module that sounds its own
   *  verdicts with `media.cue`. */
  verdictSound: z.boolean().default(true),
});
export type ModuleControls = z.infer<typeof ModuleControls>;

/** Which host control each use belongs to. */
const HOST_USES: Record<HostControl, ControlUse['control'][]> = {
  verdict: ['right', 'wrong'],
  // Not a use of its own: it rides on the verdict's.
  multiplier: [],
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

/** What the brain hears of an allowed use: the control, its value, and the host's multiplier
 *  only on a verdict, and only when the module offers the choice. */
export function controlMessage(
  controls: ModuleControls,
  from: ControlUse['from'],
  use: ControlChoice,
): ControlUse {
  const { control, value, multiplier } = use;
  const verdict = control === 'right' || control === 'wrong';
  const multiplied = verdict && multiplier !== undefined && controls.host.includes('multiplier');
  return {
    t: 'control',
    from,
    control,
    ...(value === undefined ? {} : { value }),
    ...(multiplied ? { multiplier } : {}),
  };
}
