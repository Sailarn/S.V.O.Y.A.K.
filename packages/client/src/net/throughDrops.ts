import type { ConnectionStatus } from '@/net/connectionState';
import { ServerRefusal } from '@/net/serverRefusal';

/** How long to wait before each next try. Together they outlast the heartbeat, which can take
 *  half a minute to find a dropped connection out (`timings.ts`). */
const WAITS_MS = [1_000, 2_000, 4_000, 8_000, 20_000];
/** From here up, a status is the server's own trouble, and may pass: a release restarting it. */
const SERVER_TROUBLE = 500;

/** Whether the server can be reached, as the game's own socket knows it. */
interface Reachable {
  getState: () => { status: ConnectionStatus };
  subscribe: (listener: () => void) => () => void;
}

export type Loader = <T>(load: () => Promise<T>) => Promise<T>;

function isFinal(error: unknown): boolean {
  return error instanceof ServerRefusal && error.status < SERVER_TROUBLE;
}

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal.addEventListener('abort', finish);
  });
}

/** Resolves once the server can be reached, or the loading is called off; says whether it
 *  had to wait. */
async function reached(connection: Reachable, signal: AbortSignal): Promise<boolean> {
  const isThere = () => signal.aborted || connection.getState().status === 'online';
  if (isThere()) return false;
  await new Promise<void>((resolve) => {
    const check = () => {
      if (!isThere()) return;
      stop();
      signal.removeEventListener('abort', check);
      resolve();
    };
    const stop = connection.subscribe(check);
    signal.addEventListener('abort', check);
  });
  return true;
}

/** Loads one thing after another through a network that comes and goes: what a drop cut off
 *  is waited for and asked again, however long the connection is away. What the server will
 *  not give is not asked twice. With the connection there and still nothing coming, it is
 *  given up on after the last wait, and what follows gets one try each until something comes:
 *  a server that gives no files at all is not waited on file by file. `ready` is passed
 *  before every try. */
export function createLoader({
  connection,
  signal,
  ready = () => Promise.resolve(),
}: {
  connection: Reachable;
  signal: AbortSignal;
  ready?: () => Promise<void>;
}): Loader {
  let waited = 0;
  return async (load) => {
    for (;;) {
      await ready();
      signal.throwIfAborted();
      try {
        const loaded = await load();
        waited = 0;
        return loaded;
      } catch (error) {
        const wait = WAITS_MS[waited];
        if (signal.aborted || isFinal(error) || wait === undefined) throw error;
        waited += 1;
        await pause(wait, signal);
        if (await reached(connection, signal)) waited = 0;
      }
    }
  };
}
