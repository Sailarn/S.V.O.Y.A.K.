import { writeFileSync, writeSync } from 'node:fs';
import { type Debugger, Session } from 'node:inspector';
import { workerData } from 'node:worker_threads';
import type { Watched } from './watch.ts';

/** The watcher's own thread (`watchForFreeze`). */

const STDERR = 2;
const MS_PER_SECOND = 1000;
/** How long to wait for the hung thread to say where it is. One stuck outside JavaScript
 *  never does. */
const ASK_MS = 2_000;

const { beats, beatMs, missedLimit, noteFile } = workerData as Watched;

/** Where the hung thread is, innermost call first: the only trace of why it hung. */
function whereItHangs(): Promise<string> {
  return new Promise((resolve) => {
    setTimeout(() => resolve('  somewhere outside JavaScript'), ASK_MS);
    const session = new Session();
    session.connectToMainThread();
    session.on('Debugger.paused', ({ params }) => resolve(params.callFrames.map(line).join('\n')));
    session.post('Debugger.enable');
    session.post('Debugger.pause');
  });
}

function line({ functionName, url, location }: Debugger.CallFrame): string {
  return `  at ${functionName || '(anonymous)'} (${url}:${location.lineNumber + 1})`;
}

async function endServer(): Promise<void> {
  const seconds = Math.round((beatMs * missedLimit) / MS_PER_SECOND);
  const note = `The server hung for ${seconds} s and was restarted\n${await whereItHangs().catch(String)}`;
  // Straight to the descriptor: a thread's console goes through the one that hangs.
  writeSync(STDERR, `[svoyak] ${note}\n`);
  try {
    writeFileSync(noteFile, note);
  } finally {
    process.kill(process.pid, 'SIGKILL');
  }
}

let last = Atomics.load(beats, 0);
let missed = 0;
// Counted in its own beats, never by the clock: a machine that slept stopped both threads.
const looking = setInterval(() => {
  const now = Atomics.load(beats, 0);
  missed = now === last ? missed + 1 : 0;
  last = now;
  if (missed < missedLimit) return;
  clearInterval(looking);
  void endServer();
}, beatMs);
