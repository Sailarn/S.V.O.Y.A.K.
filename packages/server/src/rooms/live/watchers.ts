import { WebSocket } from 'ws';
import { onRoomsChanged } from '../store.ts';
import { send } from './session.ts';

/** At most one «rooms changed» a second: a game in play changes its room many times a second. */
const SIGNAL_EVERY_MS = 1_000;

/** The join screens watching the list of games (D-147). */
const watchers = new Set<WebSocket>();
let signalling: NodeJS.Timeout | null = null;

function signal(): void {
  signalling = null;
  for (const socket of watchers) {
    if (socket.readyState === WebSocket.OPEN) send(socket, { t: 'rooms_changed' });
    else watchers.delete(socket);
  }
}

onRoomsChanged(() => {
  if (signalling !== null || watchers.size === 0) return;
  signalling = setTimeout(signal, SIGNAL_EVERY_MS);
  signalling.unref();
});

/** A join screen starts or stops watching the list of games. */
export function handleWatchRooms(socket: WebSocket, on: boolean): void {
  if (on) watchers.add(socket);
  else watchers.delete(socket);
}
