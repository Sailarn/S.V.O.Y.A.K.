import { useSyncExternalStore } from 'react';
import { connection } from '@/net/connection';
import type { ConnectionState } from '@/net/connectionState';

/** Reads one field of the live connection state, so a screen only re-renders when the
 *  part it shows actually changes. */
export function useConnection<T>(select: (state: ConnectionState) => T): T {
  return useSyncExternalStore(
    (listener) => connection.subscribe(listener),
    () => select(connection.getState()),
    () => select({ status: 'connecting', retryIn: 0, serverTime: null, offsetMs: 0 }),
  );
}
