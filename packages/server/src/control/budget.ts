import type { Budget, LimitSetting } from '@svoyak/protocol';
import { LIMIT_NAMES, limitOf } from '../limits/settings.ts';
import { brakeGb } from './service.ts';

const GB = 1024 ** 3;
/** Oracle Cloud's free traffic out a month (10 TB), and its price past it, as of 2026
 *  (D-169, D-203). A host with other terms sets `SVOYAK_FREE_TRAFFIC_GB` and
 *  `SVOYAK_TRAFFIC_PRICE_PER_GB`. */
const DEFAULT_FREE_TRAFFIC_GB = 10_240;
const DEFAULT_PRICE_PER_GB = 0.0085;
const CENTS = 100;

function setting(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value >= 0 && process.env[name] !== '' ? value : fallback;
}

/** How far through its UTC month `now` is, from 0 to 1. */
export function monthElapsed(now: number): number {
  const date = new Date(now);
  const start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
  const end = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
  return (now - start) / (end - start);
}

export function budgetOf(monthBytesOut: number | null, now = Date.now()): Budget {
  const freeTrafficGb = setting('SVOYAK_FREE_TRAFFIC_GB', DEFAULT_FREE_TRAFFIC_GB);
  const pricePerGb = setting('SVOYAK_TRAFFIC_PRICE_PER_GB', DEFAULT_PRICE_PER_GB);
  const projected =
    monthBytesOut === null ? null : Math.round(monthBytesOut / Math.max(monthElapsed(now), 1e-3));
  const overGb = projected === null ? null : Math.max(0, projected / GB - freeTrafficGb);
  return {
    freeTrafficGb,
    pricePerGb,
    monthBytesOut,
    projectedBytesOut: projected,
    projectedCost: overGb === null ? null : Math.round(overGb * pricePerGb * CENTS) / CENTS,
    brakeGb: brakeGb(),
    freeUntil: process.env.SVOYAK_FREE_UNTIL || null,
  };
}

export function limitSettings(): LimitSetting[] {
  return LIMIT_NAMES.map((name) => {
    const value = limitOf(name);
    return { name, value: Number.isFinite(value) ? value : null };
  });
}
