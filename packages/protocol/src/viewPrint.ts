/** A short fingerprint of a screen's copy of the room, the same on the server and the
 *  screen when both hold the same view (D-223): keys sorted, the feed left out (it is merged
 *  on the screen, not patched), then FNV-1a over the text. For the diagnostics log only. */
export function viewPrint(view: object): string {
  const { feed: _feed, ...rest } = view as { feed?: unknown };
  let hash = 0x811c9dc5;
  for (const char of canonical(rest)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** JSON with every object's keys in order, so two copies built in another order match. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value)
      .filter(([, inner]) => inner !== undefined)
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
    return `{${entries.map(([key, inner]) => `${JSON.stringify(key)}:${canonical(inner)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}
