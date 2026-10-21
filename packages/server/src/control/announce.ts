import { type ServiceChanged, ServiceMode } from '@svoyak/protocol';
import { WebSocket, type WebSocketServer } from 'ws';
import { onServiceChange, serviceState } from './service.ts';

function tell(socket: WebSocket, message: ServiceChanged): void {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

/** Every screen hears whenever the server's mode changes (D-169), and a screen connecting
 *  to a stopped server hears so right behind its welcome — an open one says nothing, as a
 *  screen takes the server for open. A stopped server shows at once on every open page.
 *  Registered after the welcome, so the welcome stays first. Returns what stops it. */
export function announceService(sockets: WebSocketServer): () => void {
  sockets.on('connection', (socket: WebSocket) => {
    const state = serviceState();
    if (state.mode !== ServiceMode.open) tell(socket, { t: 'service', state });
  });
  return onServiceChange((state) => {
    for (const socket of sockets.clients) tell(socket, { t: 'service', state });
  });
}
