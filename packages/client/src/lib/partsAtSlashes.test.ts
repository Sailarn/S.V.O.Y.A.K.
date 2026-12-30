import { describe, expect, it } from 'vitest';
import { partsAtSlashes } from '@/lib/partsAtSlashes';

describe('partsAtSlashes', () => {
  it('cuts a long list written without spaces after each slash', () => {
    const parts = partsAtSlashes('Judas Priest/SOAD/Rammstein/Iron Maiden');

    expect(parts).toEqual(['Judas Priest/', 'SOAD/', 'Rammstein/', 'Iron Maiden']);
  });

  it('keeps a short name with a slash whole', () => {
    const parts = partsAtSlashes('AC/DC, 24/7');

    expect(parts).toEqual(['AC/DC, 24/7']);
  });
});
