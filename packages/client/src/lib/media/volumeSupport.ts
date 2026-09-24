let settable: boolean | null = null;

/** Whether this browser lets a page set a clip's volume. iOS does not — every browser there
 *  is Safari underneath — so a volume slider would do nothing; only mute is offered there. */
export function canSetVolume(): boolean {
  if (settable === null) {
    try {
      const probe = document.createElement('audio');
      probe.volume = 0.5;
      settable = probe.volume === 0.5;
    } catch {
      settable = false;
    }
  }
  return settable;
}
