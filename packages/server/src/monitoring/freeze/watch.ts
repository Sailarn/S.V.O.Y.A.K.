import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { dataDir } from '../../storage/paths.ts';

/** How many times a limit the server says it is alive, and is looked in on. */
const BEATS_PER_LIMIT = 10;
const MS_PER_SECOND = 1000;

/** What the watcher needs to know, and the count the server's beats go up in. */
export interface Watched {
  beats: Int32Array;
  beatMs: number;
  /** Beats missed in a row before the server is taken for frozen. */
  missedLimit: number;
  /** Where it writes what the server was doing, for the next start to report. */
  noteFile: string;
}

function noteFile(): string {
  return join(dataDir(), 'frozen.txt');
}

/** How long the server may stop answering before it is ended, by `SVOYAK_FREEZE_LIMIT_SECONDS`;
 *  null where nothing would start it again (a developer's machine, a debugger's pause). */
export function freezeLimitMs(): number | null {
  const seconds = Number(process.env.SVOYAK_FREEZE_LIMIT_SECONDS ?? 0);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * MS_PER_SECOND : null;
}

/** Ends this process once it has hung for `limitMs`, for Docker to start it again: Docker
 *  restarts what has exited, and a hung server never does. Every game comes back paused as of
 *  its last save, as after a crash. The watcher is a thread of its own: a hung one cannot look
 *  at itself. */
export function watchForFreeze(limitMs: number): void {
  const beats = new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT));
  const beatMs = limitMs / BEATS_PER_LIMIT;
  setInterval(() => Atomics.add(beats, 0, 1), beatMs).unref();
  const watched: Watched = {
    beats,
    beatMs,
    missedLimit: BEATS_PER_LIMIT,
    noteFile: noteFile(),
  };
  // Without the process's own flags: the loader they start would double what the thread costs.
  new Worker(new URL('./watcher.ts', import.meta.url), { workerData: watched, execArgv: [] })
    .on('error', () => undefined)
    .unref();
}

/** What the last run was doing when it was ended for hanging, once; null when it was not. */
export function takeFreezeNote(): string | null {
  try {
    const note = readFileSync(noteFile(), 'utf8');
    rmSync(noteFile());
    return note;
  } catch {
    return null;
  }
}
