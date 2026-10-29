import type { PriceRange } from './model.ts';
import { asNode, attribute, type Node, textOf } from './xmlNode.ts';

// The values a pack's XML holds, read the way SIGame reads them.

export function textList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(textOf);
  return value === undefined ? [] : [textOf(value)];
}

export function number(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** A content item's `duration`, in seconds: SIGame writes a .NET time span — `00:00:02`,
 *  `00:00:02.5000000`, `1.00:00:00` with days — and a bare number is taken as seconds.
 *  NaN when it is neither. */
export function durationSeconds(value: string | undefined): number {
  if (value === undefined) return Number.NaN;
  const span = /^(?:(\d+)\.)?(\d+):(\d+):(\d+(?:\.\d+)?)$/.exec(value.trim());
  if (!span) return number(value, Number.NaN);
  const [, days = '0', hours = '0', minutes = '0', seconds = '0'] = span;
  return ((Number(days) * 24 + Number(hours)) * 60 + Number(minutes)) * 60 + Number(seconds);
}

export function oneOf<T extends string>(
  value: string | undefined,
  allowed: readonly T[],
  fallback: T,
): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function priceRange(node: Node | undefined): PriceRange | undefined {
  const set = asNode(node?.numberSet);
  if (!set) return undefined;
  return {
    minimum: number(attribute(set, 'minimum'), 0),
    maximum: number(attribute(set, 'maximum'), 0),
    step: number(attribute(set, 'step'), 0),
  };
}

/** JSON written inside a module cell; an empty object for none, or for what doesn't read. */
export function jsonOf(text: string): unknown {
  if (text.trim() === '') return {};
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}
