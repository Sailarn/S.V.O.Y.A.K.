import { afterEach, describe, expect, it, vi } from 'vitest';
import { runningRelease } from './release.ts';

describe('runningRelease', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('is the release the image was built as', () => {
    vi.stubEnv('SVOYAK_RELEASE', '20261022-120000-abc1234');

    expect(runningRelease()).toBe('20261022-120000-abc1234');
  });

  it('is none when run from a checkout', () => {
    vi.stubEnv('SVOYAK_RELEASE', '');

    expect(runningRelease()).toBeNull();
  });
});
