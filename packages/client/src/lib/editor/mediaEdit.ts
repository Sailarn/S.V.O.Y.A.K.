import {
  MEDIA_EDIT_PARAM,
  MEDIA_EDIT_PATH,
  MEDIA_EXTENSION_HEADER,
  type MediaEdit,
} from '@svoyak/protocol';
import { failureOf, whenFree } from '@/lib/editor/mediaHelper';

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const TENTHS_PER_SECOND = 10;

/** A moment as the media editor writes it: `1:05.3`. */
export function formatTime(ms: number): string {
  const tenths = Math.round(ms / (MS_PER_SECOND / TENTHS_PER_SECOND));
  const minutes = Math.floor(tenths / (SECONDS_PER_MINUTE * TENTHS_PER_SECOND));
  const seconds = (tenths % (SECONDS_PER_MINUTE * TENTHS_PER_SECOND)) / TENTHS_PER_SECOND;
  return `${minutes}:${seconds.toFixed(1).padStart(4, '0')}`;
}

/** A moment typed as `1:05.3`, `65.3` or `65`; null for anything else. */
export function parseTime(text: string): number | null {
  const match = /^\s*(?:(\d+):)?(\d+(?:[.,]\d+)?)\s*$/.exec(text);
  if (!match) return null;
  const [, minutes = '0', seconds = '0'] = match;
  return Math.round(
    (Number(minutes) * SECONDS_PER_MINUTE + Number(seconds.replace(',', '.'))) * MS_PER_SECOND,
  );
}

/** The name a part is added to the pack under: the original's, numbered. */
export function partName(original: string, index: number, extension: string): string {
  const file = original.slice(original.lastIndexOf('/') + 1);
  const dot = file.lastIndexOf('.');
  const base = dot > 0 ? file.slice(0, dot) : file;
  return `${base} — ${index + 1}.${extension}`;
}

/** One part of `file` made on the server's ffmpeg (D-186): waits while it is busy. */
export async function editPart(
  file: Blob,
  edit: MediaEdit,
  signal?: AbortSignal,
): Promise<{ part: Blob; extension: string }> {
  const query = new URLSearchParams({ [MEDIA_EDIT_PARAM]: JSON.stringify(edit) });
  const response = await whenFree(
    () =>
      fetch(`${MEDIA_EDIT_PATH}?${query}`, { method: 'POST', body: file, signal: signal ?? null }),
    signal,
  );
  if (!response.ok) throw await failureOf(response);
  return {
    part: await response.blob(),
    extension: response.headers.get(MEDIA_EXTENSION_HEADER) ?? edit.extension,
  };
}
