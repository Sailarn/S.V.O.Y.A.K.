import type { Devices } from '@svoyak/protocol';
import type { Device } from './device.ts';
import { historyDb } from './history.ts';
import { add, tallied } from './tally.ts';

const HOUR_MS = 60 * 60 * 1000;

function hourOf(at: number): number {
  return Math.floor(at / HOUR_MS) * HOUR_MS;
}

/** One more connection from `device` this hour, in the history. Never throws into the
 *  game: a connection the history can't count is left out. */
export function noteDevice(device: Device, now = Date.now()): void {
  try {
    historyDb()
      .prepare(
        `insert into devices (hour, system, browser, connections) values (?, ?, ?, 1)
         on conflict (hour, system, browser) do update set connections = connections + 1`,
      )
      .run(hourOf(now), device.system, device.browser);
  } catch {
    // History is for reading later.
  }
}

/** Devices tallied by system and by browser. */
export function devicesTally(devices: Array<Device & { count: number }>): Devices {
  const systems = new Map<string, number>();
  const browsers = new Map<string, number>();
  for (const { system, browser, count } of devices) {
    add(systems, system, count);
    add(browsers, browser, count);
  }
  return { systems: tallied(systems), browsers: tallied(browsers) };
}

/** Connections made from `from` on, by device. */
export function devicesSince(from: number): Devices {
  const rows = historyDb()
    .prepare(
      `select system, browser, sum(connections) as count from devices where hour >= ?
       group by system, browser`,
    )
    .all(hourOf(from));
  return devicesTally(rows as unknown as Array<Device & { count: number }>);
}
