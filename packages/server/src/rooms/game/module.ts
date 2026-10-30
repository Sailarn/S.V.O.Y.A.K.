import {
  hearsMedia,
  type ModuleTimer,
  NO_MODULE_CONTROLS,
  type OpenModule,
  type OpenQuestion,
} from '@svoyak/protocol';
import type { ModuleCell } from '@svoyak/siq';
import type { Viewer } from './privacy.ts';

// A module cell on the server (D-153, D-155): what the host's copy — the brain — decided,
// kept whole; each screen sees its own share of it.

/** A module cell as it opens: nothing decided yet, the brain about to start. */
export function openModule(cell: ModuleCell): OpenModule {
  return {
    ref: cell.ref,
    content: cell.content,
    settings: cell.settings,
    views: {},
    controls: NO_MODULE_CONTROLS,
    race: null,
    answers: {},
    timers: {},
    proposal: null,
  };
}

/** What a screen may see of the module: the host gets the brain's content, its saved state and
 *  what each seat typed, to start or resume the brain; every other screen gets only its own
 *  view and the controls, never the answer for the host. Its media and its cue go to the
 *  screens they are for. */
export function moduleFor(module: OpenModule, viewer: Viewer): OpenModule {
  const { content, saved, views = {}, answers, media, cue, ...everyone } = module;
  const shared = {
    ...everyone,
    ...(media && hearsMedia(media, viewer) ? { media } : {}),
    ...(cue && hearsMedia(cue, viewer) ? { cue } : {}),
  };
  if (viewer.host) return { ...shared, content, saved, answers: answers ?? {} };
  const own = viewer.seat === null ? undefined : views.seats?.[String(viewer.seat)];
  const view = own ?? views.all;
  return {
    ...shared,
    controls: { ...shared.controls, hostAnswer: null },
    ...(view === undefined ? {} : { view }),
  };
}

/** The question with its module cell as this screen may see it. */
export function withModuleFor(open: OpenQuestion, viewer: Viewer): OpenQuestion {
  return open.module ? { ...open, module: moduleFor(open.module, viewer) } : open;
}

/** How long a timer has left at `now`. */
export function timeLeft(timer: ModuleTimer, now: number): number {
  const running = timer.runningSince === null ? 0 : now - timer.runningSince;
  return Math.max(0, timer.remainingMs - running);
}

/** A module timer after the brain's move: started afresh, paused, resumed or stopped (gone). */
export function movedTimer(
  timer: ModuleTimer | undefined,
  move: { action: 'start' | 'pause' | 'resume' | 'stop'; ms: number; now: number },
): ModuleTimer | null {
  const { action, ms, now } = move;
  if (action === 'stop') return null;
  if (action === 'start') return { remainingMs: ms, runningSince: now };
  if (!timer) return null;
  if (action === 'pause') return { remainingMs: timeLeft(timer, now), runningSince: null };
  return timer.runningSince === null ? { ...timer, runningSince: now } : timer;
}
