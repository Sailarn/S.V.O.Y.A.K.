import { describe, expect, it } from 'vitest';
import { moduleFolder, moduleRefOfPath } from './svoyak.ts';

describe('moduleRefOfPath', () => {
  it('gives the module a file in its folder belongs to', () => {
    const path = `${moduleFolder('speed-round@0.1.0')}play.js`;

    expect(moduleRefOfPath(path)).toBe('speed-round@0.1.0');
  });

  it('is null for media and for a folder that is not a module reference', () => {
    expect(moduleRefOfPath('Images/a.png')).toBeNull();
    expect(moduleRefOfPath('modules/not a ref/play.js')).toBeNull();
    expect(moduleRefOfPath('modules/speed-round@0.1.0')).toBeNull();
  });
});
