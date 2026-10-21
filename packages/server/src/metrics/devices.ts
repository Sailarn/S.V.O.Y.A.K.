import type { IncomingMessage } from 'node:http';
import type { Devices, Tally } from '@svoyak/protocol';
import type { WebSocket, WebSocketServer } from 'ws';
import { type Device, deviceParts } from './device.ts';
import { historyDb } from './history.ts';

const HOUR_MS = 60 * 60 * 1000;

/** Every open connection's device, for the admin's picture of who is on what now. */
const open = new Map<WebSocket, Device>();

/** One more connection from `device` this hour, in the history. Never throws into the
 *  game: a connection the history can't count is left out. */
function noteConnection(device: Device, now: number): void {
  try {
    historyDb()
      .prepare(
        `insert into devices (hour, system, browser, connections) values (?, ?, ?, 1)
         on conflict (hour, system, browser) do update set connections = connections + 1`,
      )
      .run(Math.floor(now / HOUR_MS) * HOUR_MS, device.system, device.browser);
  } catch {
    // History is for reading later.
  }
}

/** Counts every connection by the device it comes from, while it is open and in the
 *  history (D-165). */
export function watchDevices(sockets: WebSocketServer): void {
  sockets.on('connection', (socket: WebSocket, request: IncomingMessage) => {
    const device = deviceParts(request.headers['user-agent'] ?? '');
    open.set(socket, device);
    noteConnection(device, Date.now());
    socket.once('close', () => open.delete(socket));
  });
}

function tallied(counts: Map<string, number>): Tally[] {
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((left, right) => right.count - left.count);
}

function tally(devices: Array<Device & { count: number }>): Devices {
  const systems = new Map<string, number>();
  const browsers = new Map<string, number>();
  for (const { system, browser, count } of devices) {
    systems.set(system, (systems.get(system) ?? 0) + count);
    browsers.set(browser, (browsers.get(browser) ?? 0) + count);
  }
  return { systems: tallied(systems), browsers: tallied(browsers) };
}

export function devicesNow(): Devices {
  return tally([...open.values()].map((device) => ({ ...device, count: 1 })));
}

/** Connections made from `from` on, by device. */
export function devicesSince(from: number): Devices {
  const rows = historyDb()
    .prepare(
      `select system, browser, sum(connections) as count from devices where hour >= ?
       group by system, browser`,
    )
    .all(Math.floor(from / HOUR_MS) * HOUR_MS);
  return tally(rows as unknown as Array<Device & { count: number }>);
}
