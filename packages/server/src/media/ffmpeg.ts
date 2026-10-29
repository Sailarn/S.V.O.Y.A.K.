import { execFile } from 'node:child_process';
import { constants, setPriority } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import type { ConvertTarget } from '@svoyak/protocol';

const run = promisify(execFile);

/** A conversion longer than this is given up: a pack's clip, not a film. */
export const CONVERT_TIMEOUT_MS = 5 * 60_000;

/** What ffmpeg is asked to write, per target (D-122): video every browser and phone plays,
 *  sound as MP3, a picture as PNG. */
const OUTPUT_ARGUMENTS: Record<ConvertTarget, readonly string[]> = {
  mp4: [
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    // H.264 wants even sides.
    '-vf',
    'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-movflags',
    '+faststart',
  ],
  mp3: ['-vn', '-c:a', 'libmp3lame', '-q:a', '4'],
  png: ['-frames:v', '1'],
};

let checked: Promise<boolean> | null = null;

/** Whether this machine has ffmpeg and ffprobe; asked once. */
export function hasFfmpeg(): Promise<boolean> {
  checked ??= Promise.all([run('ffmpeg', ['-version']), run('ffprobe', ['-version'])]).then(
    () => true,
    () => false,
  );
  return checked;
}

/** The codecs of a file's first video and audio streams, or null for none. */
export async function probe(path: string): Promise<{ video: string | null; audio: string | null }> {
  const { stdout } = await run('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'stream=codec_type,codec_name',
    '-of',
    'json',
    path,
  ]);
  const streams: { codec_type?: string; codec_name?: string }[] =
    (JSON.parse(stdout) as { streams?: { codec_type?: string; codec_name?: string }[] }).streams ??
    [];
  const codecOf = (type: string) =>
    streams.find((stream) => stream.codec_type === type)?.codec_name ?? null;
  return { video: codecOf('video'), audio: codecOf('audio') };
}

/** H.264 video, with AAC sound or none: plays everywhere as it is. */
function playsEverywhere(streams: { video: string | null; audio: string | null }): boolean {
  return streams.video === 'h264' && (streams.audio === null || streams.audio === 'aac');
}

/** A conversion runs below everything else on the machine: a game's turn never waits on it
 *  (D-187). A machine that won't lower it still converts. */
function giveWay(pid: number | undefined): void {
  if (pid === undefined) return;
  try {
    setPriority(pid, constants.priority.PRIORITY_LOW);
  } catch {
    // Lowering one's own child is allowed everywhere it matters; elsewhere it runs as it is.
  }
}

/** ffmpeg with `args`, at the lowest priority and within the time limit; throws when it fails. */
export async function runFfmpeg(args: readonly string[]): Promise<void> {
  const job = run('ffmpeg', ['-v', 'error', '-y', ...args], { timeout: CONVERT_TIMEOUT_MS });
  giveWay(job.child.pid);
  await job;
}

/** The file at `source` converted to `target`, written beside it: its path, or null when
 *  `ifNeeded` and an MP4 already plays everywhere. Throws when ffmpeg can't read it. */
export async function convert(
  source: string,
  target: ConvertTarget,
  ifNeeded: boolean,
): Promise<string | null> {
  if (ifNeeded && target === 'mp4' && playsEverywhere(await probe(source))) return null;
  const output = join(dirname(source), `converted.${target}`);
  await runFfmpeg(['-i', source, ...OUTPUT_ARGUMENTS[target], output]);
  return output;
}
