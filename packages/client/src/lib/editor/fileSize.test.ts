import { describe, expect, it } from 'vitest';
import { fileSize } from '@/lib/editor/fileSize';

describe('fileSize', () => {
  it('writes megabytes and kilobytes in the person’s language', () => {
    expect(fileSize(1_250_000, 'en')).toBe('1.3 MB');
    expect(fileSize(340_000, 'en')).toBe('340 kB');
  });
});
