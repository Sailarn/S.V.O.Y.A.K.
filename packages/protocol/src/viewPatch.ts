/** A room view's change, as the few places in it that differ (D-206): a screen keeps the
 *  view it was last sent and applies each patch to it, instead of being sent the whole room
 *  (~50–100 KB) on every change. */

/** One place in the view, as the keys and indexes leading to it. */
export type PatchPath = (string | number)[];

/** Set the value at a path, or — with no value — take the key away. */
export type PatchOp = [path: PatchPath] | [path: PatchPath, value: unknown];

type Plain = Record<string, unknown>;

function isPlain(value: unknown): value is Plain {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Whether two values, as JSON would carry them, are the same. */
function same(before: unknown, after: unknown): boolean {
  if (before === after) return true;
  if (Array.isArray(before) && Array.isArray(after)) {
    return before.length === after.length && before.every((item, at) => same(item, after[at]));
  }
  if (isPlain(before) && isPlain(after)) {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    return [...keys].every((key) => same(before[key], after[key]));
  }
  return false;
}

function collect(before: unknown, after: unknown, path: PatchPath, ops: PatchOp[]): void {
  if (same(before, after)) return;
  if (Array.isArray(before) && Array.isArray(after) && before.length === after.length) {
    for (let at = 0; at < after.length; at++) collect(before[at], after[at], [...path, at], ops);
    return;
  }
  if (isPlain(before) && isPlain(after)) {
    for (const key of Object.keys(before)) {
      if (!(key in after) || after[key] === undefined) {
        if (before[key] !== undefined) ops.push([[...path, key]]);
      }
    }
    for (const [key, value] of Object.entries(after)) {
      if (value !== undefined) collect(before[key], value, [...path, key], ops);
    }
    return;
  }
  ops.push([path, after]);
}

/** The ops that turn `before` into `after`: objects compared key by key, lists of the same
 *  length item by item, anything else replaced whole. Empty when nothing changed. */
export function diffView(before: unknown, after: unknown): PatchOp[] {
  const ops: PatchOp[] = [];
  collect(before, after, [], ops);
  return ops;
}

function setAt(target: unknown, path: PatchPath, op: PatchOp): unknown {
  const [head, ...rest] = path;
  if (head === undefined) return op.length === 2 ? op[1] : undefined;
  if (Array.isArray(target) && typeof head === 'number') {
    const copy = [...target];
    copy[head] = setAt(target[head], rest, op);
    return copy;
  }
  const copy: Plain = isPlain(target) ? { ...target } : {};
  if (rest.length === 0 && op.length === 1) {
    delete copy[String(head)];
    return copy;
  }
  copy[String(head)] = setAt(copy[String(head)], rest, op);
  return copy;
}

/** `base` with every op applied, as a new value: what is untouched is shared with `base`,
 *  so a screen re-renders only what changed. */
export function applyPatch<View>(base: View, ops: PatchOp[]): View {
  let result: unknown = base;
  for (const op of ops) result = setAt(result, op[0], op);
  return result as View;
}
