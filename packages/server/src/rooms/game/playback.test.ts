import { playbackPosition } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import {
  controlPlayback,
  freshPlayback,
  holdPlayback,
  releasePlayback,
  shiftPlayback,
} from './playback.ts';

describe('a shared clip', () => {
  it('runs from its start at the moment it began', () => {
    expect(playbackPosition(freshPlayback(1_000), null, 4_000)).toBe(3);
  });

  it('stands where the host paused it, and runs again from there', () => {
    const playback = freshPlayback(0);

    controlPlayback(playback, { action: 'pause', position: 5 }, 5_000);
    expect(playbackPosition(playback, null, 9_000)).toBe(5);
    controlPlayback(playback, { action: 'play', position: 5 }, 9_000);

    expect(playbackPosition(playback, null, 11_000)).toBe(7);
  });

  it('jumps where the host seeks, playing on', () => {
    const playback = freshPlayback(0);

    controlPlayback(playback, { action: 'seek', position: 30 }, 2_000);

    expect(playbackPosition(playback, null, 3_000)).toBe(31);
  });

  it('holds for an answer, and runs on from the same point once let go', () => {
    const playback = freshPlayback(0);

    holdPlayback(playback, 4_000);
    expect(playbackPosition(playback, null, 20_000)).toBe(4);
    releasePlayback(playback, 20_000);

    expect(playbackPosition(playback, null, 21_000)).toBe(5);
  });

  it("stands still through the game's pause, and runs on after it", () => {
    const playback = freshPlayback(0);

    expect(playbackPosition(playback, 3_000, 10_000)).toBe(3);
    shiftPlayback(playback, 7_000);

    expect(playbackPosition(playback, null, 11_000)).toBe(4);
  });
});
