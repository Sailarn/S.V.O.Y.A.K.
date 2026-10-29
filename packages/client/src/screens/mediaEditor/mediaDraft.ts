import type { CropRect, MediaEdit, TimeRange } from '@svoyak/protocol';

/** The file being edited: where it came from, and whether it is a video. */
export interface MediaSource {
  /** Its path in the pack, or its name from the disk: what the parts are named after. */
  name: string;
  file: Blob;
  video: boolean;
  extension: string;
}

export const SOUND_MODES = ['keep', 'all', 'stretches'] as const;
export type SoundMode = (typeof SOUND_MODES)[number];

/** What the author has asked of the file so far (D-186). */
export interface MediaDraft {
  parts: TimeRange[];
  sound: SoundMode;
  mutes: TimeRange[];
  soundOnly: boolean;
  crop: CropRect | null;
}

export const EMPTY_DRAFT: MediaDraft = {
  parts: [],
  sound: 'keep',
  mutes: [],
  soundOnly: false,
  crop: null,
};

/** The extension of a file name, lower case; '' for none. */
export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > name.lastIndexOf('/') ? name.slice(dot + 1).toLowerCase() : '';
}

/** A video's own choices count only for a video; a sound taken out has no picture to crop. */
function forSource(draft: MediaDraft, video: boolean): Pick<MediaEdit, 'soundOnly' | 'crop'> {
  const soundOnly = video && draft.soundOnly;
  return { soundOnly, crop: video && !soundOnly ? draft.crop : null };
}

/** One edit for each part — the whole file when none is marked — to send to the server. */
export function editsOf(source: MediaSource, draft: MediaDraft, durationMs: number): MediaEdit[] {
  const parts = draft.parts.length > 0 ? draft.parts : [{ fromMs: 0, toMs: durationMs }];
  return parts.map((part) => ({
    part,
    video: source.video,
    extension: source.extension,
    muteAll: draft.sound === 'all',
    mute: draft.sound === 'stretches' ? draft.mutes : [],
    ...forSource(draft, source.video),
  }));
}

/** A new stretch from `atMs`, ten seconds long or to the end. */
export function rangeFrom(atMs: number, durationMs: number): TimeRange {
  const start = Math.min(Math.max(0, atMs), Math.max(0, durationMs - 1));
  return { fromMs: Math.round(start), toMs: Math.round(Math.min(durationMs, start + 10_000)) };
}

/** Whether a stretch is one the server will take. */
export function isValidRange(range: TimeRange, durationMs: number): boolean {
  return range.fromMs >= 0 && range.toMs > range.fromMs && range.toMs <= durationMs + 1;
}
