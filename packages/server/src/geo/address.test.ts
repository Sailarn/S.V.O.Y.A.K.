import { describe, expect, it } from 'vitest';
import { addressKey } from './address.ts';

describe('addressKey', () => {
  it('numbers an IPv4 address, plain or wrapped in IPv6', () => {
    expect(addressKey('1.0.1.0')).toEqual({ family: 4, key: 16_777_472 });
    expect(addressKey('::ffff:1.0.1.0')).toEqual({ family: 4, key: 16_777_472 });
  });

  it('spells an IPv6 address out in full', () => {
    expect(addressKey('2001:db8::1')).toEqual({
      family: 6,
      key: '20010db8000000000000000000000001',
    });
    expect(addressKey('::')).toEqual({ family: 6, key: '0'.repeat(32) });
  });

  it('is null for anything else', () => {
    expect(addressKey('not an address')).toBeNull();
    expect(addressKey('')).toBeNull();
  });
});
