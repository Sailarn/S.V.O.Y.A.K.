import { describe, expect, it } from 'vitest';
import { appVersion } from '@/lib/appVersion';

describe('appVersion', () => {
  it('names the released version and the commit the build came from', () => {
    expect(appVersion({ version: 'v2.0.0', release: '20261029-181940-487f617' })).toBe(
      'v2.0.0 · 487f617',
    );
  });

  it('says a build made by hand is one', () => {
    expect(appVersion({})).toBe('dev');
  });

  it('says so too for a build with no release behind it yet', () => {
    expect(appVersion({ version: '', release: '20261029-181940-487f617' })).toBe('dev · 487f617');
  });
});
