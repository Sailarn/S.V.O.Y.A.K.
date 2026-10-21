const KB = 1024;
const MB = KB * 1024;
const GB = MB * 1024;
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** "512 KB", "3.4 MB", "11.57 GB". */
export function bytes(count: number): string {
  if (count >= GB) return `${(count / GB).toFixed(2)} GB`;
  if (count >= MB) return `${(count / MB).toFixed(1)} MB`;
  return `${Math.round(count / KB)} KB`;
}

/** "just now", "4 min ago", "3 h ago", "2 d ago". */
export function ago(at: number, now = Date.now()): string {
  const passed = now - at;
  if (passed < MINUTE_MS) return 'just now';
  if (passed < HOUR_MS) return `${Math.floor(passed / MINUTE_MS)} min ago`;
  if (passed < DAY_MS) return `${Math.floor(passed / HOUR_MS)} h ago`;
  return `${Math.floor(passed / DAY_MS)} d ago`;
}

/** "45 s", "12 min", "1 h 20 min". */
export function span(ms: number): string {
  if (ms < MINUTE_MS) return `${Math.round(ms / 1000)} s`;
  if (ms < HOUR_MS) return `${Math.round(ms / MINUTE_MS)} min`;
  const hours = Math.floor(ms / HOUR_MS);
  const minutes = Math.round((ms % HOUR_MS) / MINUTE_MS);
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

/** A chart's time label: the hour for a day or less, the date beyond. */
export function tick(at: number, wide: boolean): string {
  const date = new Date(at);
  return wide
    ? date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
    : date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

/** How full something is, for its colour: calm, worth a look, or act now. */
export function level(share: number): 'good' | 'warn' | 'onair' {
  if (share >= 0.8) return 'onair';
  if (share >= 0.5) return 'warn';
  return 'good';
}
