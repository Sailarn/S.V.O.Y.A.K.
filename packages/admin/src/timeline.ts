/** A game's log as a timeline to read (D-207): one row per line, its time, its kind, and the
 *  line in a few words. */
export interface TimelineRow {
  time: string;
  kind: string;
  text: string;
}

type Line = Record<string, unknown> & { at?: string; kind?: string };

const HIDDEN_IN_TEXT = new Set(['at', 'kind', 'traffic', 'members']);

function clockText(clocks: unknown): string {
  if (typeof clocks !== 'object' || clocks === null) return '';
  const parts = Object.entries(clocks).map(([place, value]) =>
    place.endsWith('Deadline') && typeof value === 'number'
      ? `${place.split('.').at(-1)} ${(value / 1000).toFixed(1)} s left`
      : `${place.split('.').at(-1)} ${String(value)}`,
  );
  return parts.length > 0 ? ` · ${parts.join(', ')}` : '';
}

function lineText(line: Line): string {
  const { clocks, ...rest } = line;
  const fields = Object.entries(rest)
    .filter(([key]) => !HIDDEN_IN_TEXT.has(key))
    .map(
      ([key, value]) =>
        `${key}=${typeof value === 'object' ? JSON.stringify(value) : String(value)}`,
    );
  return `${fields.join(' ')}${clockText(clocks)}`;
}

/** The log's lines, oldest first; a line that is not JSON is left out. */
export function timelineOf(log: string): TimelineRow[] {
  const rows: TimelineRow[] = [];
  for (const raw of log.split('\n')) {
    if (!raw.trim()) continue;
    try {
      const line = JSON.parse(raw) as Line;
      rows.push({
        time: (line.at ?? '').slice(11, 19),
        kind: line.kind ?? '?',
        text: lineText(line),
      });
    } catch {
      // A torn last line, say: the rest still reads.
    }
  }
  return rows;
}
