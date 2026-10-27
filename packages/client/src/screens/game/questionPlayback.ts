import type { OpenQuestion, PlaybackAction, PlaybackPart } from '@svoyak/protocol';
import type { MediaBarMode } from '@/screens/game/MediaBar';

/** How the open question's clips play on this screen (D-88): live, on the playback the
 *  host drives, with the host's own hold on it; the pack's background music beside them. */
export function questionPlayback(
  open: OpenQuestion,
  host: {
    pausedSince: number | null;
    onControlMedia?: (part: PlaybackPart, action: PlaybackAction, position: number) => void;
  },
) {
  const { reveal } = open;
  // Live, the question's clips follow the shared playback the host drives (D-88); looked
  // back at, they are this device's own.
  const control = host.onControlMedia;
  const hostControl = (part: PlaybackPart): (MediaBarMode & { kind: 'host' }) | undefined =>
    control
      ? { kind: 'host', onControl: (action, position) => control(part, action, position) }
      : undefined;
  const questionControl = hostControl('question');
  const liveSync = reveal
    ? {}
    : {
        follows: { playback: open.playback, frozenAt: host.pausedSince },
        ...(questionControl ? { onControl: questionControl } : {}),
      };
  const answerControl = hostControl('answer');
  // The pack's background music, under every step after its own until a clip takes over —
  // on its own playback, so a step changing doesn't start it again.
  const background = open.background && !reveal ? open.background : null;
  const backgroundItem = background ? open.prompt[background.index] : undefined;
  return { live: liveSync, answerControl, background, backgroundItem };
}
