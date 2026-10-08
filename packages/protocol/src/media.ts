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
