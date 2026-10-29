import type { MediaEdit, TimeRange } from '@svoyak/protocol';

// How the media editor's ffmpeg is asked for one part of a file (D-186): a copy of the original
// wherever nothing else is asked, re-encoding only what a crop or a muted stretch must.

/** The codecs of a file's first picture and sound, as ffprobe names them. */
export interface Streams {
  video: string | null;
  audio: string | null;
}

/** What ffmpeg is given after its input, and the extension the result is written with. */
export interface EditPlan {
  input: string[];
  output: string[];
  extension: string;
}

/** A file asked for what it does not have: a sound from a silent video, a picture from a song. */
export class NothingToEdit extends Error {}

/** Pictures an MP4 holds as they are. */
const MP4_VIDEO = new Set(['h264', 'hevc', 'av1', 'vp9', 'mpeg4']);
/** Sound an MP4 holds as it is. */
const MP4_AUDIO = new Set(['aac', 'mp3', 'opus', 'ac3', 'eac3', 'alac']);
/** Where a sound copied out as it is goes. */
const SOUND_CONTAINER: Record<string, string> = {
  mp3: 'mp3',
  aac: 'm4a',
  alac: 'm4a',
  opus: 'ogg',
  vorbis: 'ogg',
  flac: 'flac',
  pcm_s16le: 'wav',
  pcm_s24le: 'wav',
  pcm_u8: 'wav',
  pcm_f32le: 'wav',
};
/** A sound that must be re-encoded (a muted stretch) is written as its own kind where it can be. */
const SOUND_ENCODER: Record<string, { args: string[]; extension: string }> = {
  mp3: { args: ['-c:a', 'libmp3lame', '-q:a', '2'], extension: 'mp3' },
  flac: { args: ['-c:a', 'flac'], extension: 'flac' },
  pcm_s16le: { args: ['-c:a', 'pcm_s16le'], extension: 'wav' },
};
const AAC = ['-c:a', 'aac', '-b:a', '192k'];
const ANY_SOUND = { args: AAC, extension: 'm4a' };
const H264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p'];
const MILLISECONDS_PER_SECOND = 1000;

function seconds(ms: number): string {
  return (ms / MILLISECONDS_PER_SECOND).toFixed(3);
}

/** The volume filter that silences the muted stretches inside the part, on the part's own
 *  clock; null when none falls inside it. */
export function muteFilter(mute: readonly TimeRange[], part: TimeRange): string | null {
  const inside = mute
    .map((range) => ({
      from: Math.max(range.fromMs, part.fromMs) - part.fromMs,
      to: Math.min(range.toMs, part.toMs) - part.fromMs,
    }))
    .filter((range) => range.to > range.from);
  if (inside.length === 0) return null;
  const between = inside.map((range) => `between(t,${seconds(range.from)},${seconds(range.to)})`);
  return `volume=enable='${between.join('+')}':volume=0`;
}

function evenDown(value: number): number {
  return value - (value % 2);
}

function soundPlan(audio: string | null, mute: string | null): Omit<EditPlan, 'input'> {
  if (audio === null) throw new NothingToEdit('The file has no sound.');
  const only = ['-vn', '-map', '0:a:0'];
  const container = SOUND_CONTAINER[audio];
  if (mute === null && container)
    return { output: [...only, '-c:a', 'copy'], extension: container };
  const encoder = SOUND_ENCODER[audio] ?? ANY_SOUND;
  const filter = mute === null ? [] : ['-af', mute];
  return { output: [...only, ...filter, ...encoder.args], extension: encoder.extension };
}

function videoPlan(
  edit: MediaEdit,
  streams: Streams,
  mute: string | null,
): Omit<EditPlan, 'input'> {
  if (streams.video === null) throw new NothingToEdit('The file has no picture.');
  const keepSound = !edit.muteAll && streams.audio !== null;
  const maps = ['-map', '0:v:0', ...(keepSound ? ['-map', '0:a:0'] : [])];
  if (edit.crop === null && mute === null) {
    return { output: [...maps, '-c', 'copy'], extension: edit.extension };
  }
  const { crop } = edit;
  const picture = crop
    ? ['-vf', `crop=${evenDown(crop.width)}:${evenDown(crop.height)}:${crop.x}:${crop.y}`, ...H264]
    : MP4_VIDEO.has(streams.video)
      ? ['-c:v', 'copy']
      : H264;
  const sound = !keepSound
    ? []
    : mute !== null
      ? ['-af', mute, ...AAC]
      : MP4_AUDIO.has(streams.audio ?? '')
        ? ['-c:a', 'copy']
        : AAC;
  return { output: [...maps, ...picture, ...sound, '-movflags', '+faststart'], extension: 'mp4' };
}

/** ffmpeg's arguments for one part of a file: the input's seek, the output's streams and codecs,
 *  and the result's extension. Throws `NothingToEdit` for what the file lacks. */
export function editPlan(edit: MediaEdit, streams: Streams): EditPlan {
  const input = [
    '-ss',
    seconds(edit.part.fromMs),
    '-t',
    seconds(edit.part.toMs - edit.part.fromMs),
  ];
  const mute = edit.muteAll ? null : muteFilter(edit.mute, edit.part);
  const output =
    edit.video && !edit.soundOnly ? videoPlan(edit, streams, mute) : soundPlan(streams.audio, mute);
  return { input, ...output };
}
