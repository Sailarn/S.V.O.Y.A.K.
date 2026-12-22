import type { DiagnosticReport } from '@svoyak/protocol';

/** One line for the diagnostics log, from anywhere on the screen. */
export type ScreenNote = Pick<DiagnosticReport, 'kind' | 'data'>;

const listeners = new Set<(note: ScreenNote) => void>();

/** Tells the diagnostics log something the game's own screens saw (D-223): a press, a
 *  resync. Only the reporter listens; with none listening it goes nowhere. */
export function noteForLog(kind: ScreenNote['kind'], data: ScreenNote['data']): void {
  for (const listener of listeners) listener({ kind, data });
}

export function onNoteForLog(listener: (note: ScreenNote) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
