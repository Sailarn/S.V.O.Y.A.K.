import { describe, expect, it } from 'vitest';
import {
  cuePlayed,
  hearsMedia,
  type ModuleMedia,
  mediaPlayed,
  moduleMediaPosition,
} from './moduleCell.ts';

const MUSIC: ModuleMedia = {
  source: { file: 'set.mp3' },
  fromMs: 0,
  toMs: null,
  loop: true,
  for: 'all',
  startedAt: 10_000,
  pausedAt: null,
};

describe('moduleMediaPosition', () => {
  it('runs on from its start with the clock', () => {
    expect(moduleMediaPosition(MUSIC, 14_000, 60)).toBe(4);
  });

  it('goes round again from its start once a looping one reaches its end', () => {
    expect(moduleMediaPosition(MUSIC, 10_000 + 65_000, 60)).toBe(5);
    expect(moduleMediaPosition({ ...MUSIC, fromMs: 2_000, toMs: 12_000 }, 25_000, 60)).toBe(7);
  });

  it('runs past its end when it plays once, and stands where a pause stopped it', () => {
    expect(moduleMediaPosition({ ...MUSIC, loop: false }, 75_000, 60)).toBe(65);
    expect(moduleMediaPosition({ ...MUSIC, pausedAt: 13_000 }, 99_000, 60)).toBe(3);
  });

  it('cannot loop a file whose length is not known yet', () => {
    expect(moduleMediaPosition(MUSIC, 75_000, Number.NaN)).toBe(65);
  });
});

describe('mediaPlayed', () => {
  it('plays the pack file or the asset the brain names, from now; nothing for a stop', () => {
    expect(mediaPlayed({ t: 'media', action: 'play', file: 'set.mp3', loop: true }, 5)).toEqual({
      ...MUSIC,
      startedAt: 5,
    });
    expect(mediaPlayed({ t: 'media', action: 'play', name: 'intro', for: 2 }, 5)?.source).toEqual({
      asset: 'intro',
    });
    expect(mediaPlayed({ t: 'media', action: 'stop' }, 5)).toBeUndefined();
  });
});

describe('cuePlayed', () => {
  it('sounds the asset the brain names, for everyone unless it says whom, marked with now', () => {
    expect(cuePlayed({ t: 'cue', name: 'right' }, 5)).toEqual({
      asset: 'right',
      for: 'all',
      at: 5,
    });
    expect(cuePlayed({ t: 'cue', name: 'right', for: 'host' }, 5)?.for).toBe('host');
    expect(cuePlayed({ t: 'media', action: 'stop' }, 5)).toBeUndefined();
  });
});

describe('hearsMedia', () => {
  it('lets in everyone for all, the host for the host, a seat for itself', () => {
    expect(hearsMedia(MUSIC, { host: false, seat: null })).toBe(true);
    expect(hearsMedia({ ...MUSIC, for: 'host' }, { host: true, seat: null })).toBe(true);
    expect(hearsMedia({ ...MUSIC, for: 'host' }, { host: false, seat: 1 })).toBe(false);
    expect(hearsMedia({ ...MUSIC, for: 2 }, { host: false, seat: 2 })).toBe(true);
    expect(hearsMedia({ ...MUSIC, for: 2 }, { host: true, seat: null })).toBe(false);
  });
});
