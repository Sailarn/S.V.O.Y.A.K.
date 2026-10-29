import { z } from 'zod';

/** The pack editor's media helper on the server (D-112, D-122): it downloads links a
 *  browser can't, and converts files with ffmpeg when the machine has it. Nothing it
 *  handles is kept. */
export const MEDIA_ABILITIES_PATH = '/api/media/abilities';
export const MEDIA_FETCH_PATH = '/api/media/fetch';
export const MEDIA_CONVERT_PATH = '/api/media/convert';

export interface MediaAbilities {
  /** ffmpeg and ffprobe are installed: files can be converted. */
  ffmpeg: boolean;
}

/** A link to download, sent as JSON to `MEDIA_FETCH_PATH`. */
export const MediaFetchRequest = z.object({
  url: z
    .string()
    .url()
    .refine((url) => /^https?:\/\//i.test(url), 'only http and https'),
});
export type MediaFetchRequest = z.infer<typeof MediaFetchRequest>;

/** What a file is converted to: SIGame's and every browser's safe formats. */
export const CONVERT_TARGETS = ['mp4', 'mp3', 'png'] as const;
export type ConvertTarget = (typeof CONVERT_TARGETS)[number];

/** `MEDIA_CONVERT_PATH`'s query: the target, and whether a file already fine comes back
 *  `204` untouched (an MP4 that is H.264 and AAC). */
export const CONVERT_TARGET_PARAM = 'to';
export const CONVERT_IF_NEEDED_PARAM = 'ifNeeded';

/** The media editor (D-186): one file in, one part of it out, changed only as asked. */
export const MEDIA_EDIT_PATH = '/api/media/edit';
/** `MEDIA_EDIT_PATH`'s query: the edit, as JSON. */
export const MEDIA_EDIT_PARAM = 'edit';
/** The answer's header naming the result's extension: a copy keeps the original's, a re-encoded
 *  one or a sound taken out of a video has its own. */
export const MEDIA_EXTENSION_HEADER = 'x-svoyak-extension';

/** A stretch of the file, in milliseconds from its start. */
export const TimeRange = z
  .object({ fromMs: z.number().int().min(0), toMs: z.number().int().min(1) })
  .refine((range) => range.toMs > range.fromMs, 'it ends before it starts');
export type TimeRange = z.infer<typeof TimeRange>;

/** A rectangle of a video, in its own pixels. */
export const CropRect = z.object({
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  width: z.number().int().min(2),
  height: z.number().int().min(2),
});
export type CropRect = z.infer<typeof CropRect>;

/** What to make of one part of a file. Mute ranges count on the whole file's clock. */
export const MediaEdit = z.object({
  part: TimeRange,
  /** The file is a video: its picture is kept unless `soundOnly`. */
  video: z.boolean(),
  /** The original's extension, which a plain copy keeps. */
  extension: z.string().regex(/^[a-z0-9]{1,5}$/),
  soundOnly: z.boolean().default(false),
  muteAll: z.boolean().default(false),
  mute: z.array(TimeRange).max(20).default([]),
  crop: CropRect.nullable().default(null),
});
export type MediaEdit = z.infer<typeof MediaEdit>;
