import { describe, expect, it } from 'vitest';
import { appVersion } from '@/lib/appVersion';

describe('appVersion', () => {
  it('names the build by its commit', () => {
    expect(appVersion('20261021-152613-c93a821')).toBe('v1.0.0 · c93a821');
  });

  it('is the version alone when built by hand', () => {
    expect(appVersion(undefined)).toBe('v1.0.0');
  });
});
