import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ServiceMode,
  type ServiceState,
  ServiceStopper,
  type ServiceStopper as Stopper,
} from '@svoyak/protocol';
import { dataDir } from '../storage/paths.ts';

/** Whether the server takes games (D-169), and the traffic brake's level. Kept in the data
 *  folder, so a restart keeps a stopped server stopped. */
interface Saved {
  state: ServiceState;
  /** GB sent out this month past which the server stops taking new games; 0 is off. */
  brakeGb: number;
}

/** The brake as a fresh server has it: just short of Oracle Cloud's free 10 TB. */
const DEFAULT_BRAKE_GB = 9_000;
const OPEN: ServiceState = { mode: ServiceMode.open, by: null, since: null };

let saved: Saved | null = null;
let loadedFrom: string | null = null;
const listeners = new Set<(state: ServiceState) => void>();

function fileOf(): string {
  return join(dataDir(), 'control.json');
}

function current(): Saved {
  const file = fileOf();
  if (saved && loadedFrom === file) return saved;
  loadedFrom = file;
  try {
    saved = JSON.parse(readFileSync(file, 'utf8')) as Saved;
  } catch {
    saved = { state: OPEN, brakeGb: DEFAULT_BRAKE_GB };
  }
  return saved;
}

function save(next: Saved): void {
  saved = next;
  const file = fileOf();
  mkdirSync(dataDir(), { recursive: true });
  writeFileSync(`${file}.tmp`, JSON.stringify(next));
  renameSync(`${file}.tmp`, file);
}

export function serviceState(): ServiceState {
  return current().state;
}

/** No newcomers: no new rooms, uploads or people joining a game they were not in. */
export function takesNoNewcomers(): boolean {
  return serviceState().mode !== ServiceMode.open;
}

/** Every game held and no media served. */
export function isPaused(): boolean {
  return serviceState().mode === ServiceMode.paused;
}

export function brakeGb(): number {
  return current().brakeGb;
}

export function setBrakeGb(gb: number): void {
  save({ ...current(), brakeGb: Math.max(0, Math.round(gb)) });
}

/** Sets the mode, saying who did; the listeners hear of a real change. */
export function setServiceMode(mode: ServiceMode, by: Stopper, now = Date.now()): void {
  if (serviceState().mode === mode) return;
  const state: ServiceState = mode === ServiceMode.open ? OPEN : { mode, by, since: now };
  save({ ...current(), state });
  for (const listener of listeners) listener(state);
}

/** Calls `listener` on every change of mode; returns what stops it. */
export function onServiceChange(listener: (state: ServiceState) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The traffic brake (D-169): past its level this month, the server stops taking new games
 *  by itself. It never opens the server again — that is the owner's call. */
export function checkTrafficBrake(monthBytesOut: number | null): void {
  const level = brakeGb();
  if (level === 0 || monthBytesOut === null) return;
  if (serviceState().mode !== ServiceMode.open) return;
  if (monthBytesOut >= level * 1024 ** 3) {
    setServiceMode(ServiceMode.noNewGames, ServiceStopper.traffic);
  }
}

/** Only for tests: forget what is held in memory. */
export function resetService(): void {
  saved = null;
  loadedFrom = null;
  listeners.clear();
}
