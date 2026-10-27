import { afterEach, describe, expect, it } from 'vitest';
import { ConnectionCount } from './connections.ts';

afterEach(() => {
  delete process.env.SVOYAK_CONNECTIONS_PER_ADDRESS;
  delete process.env.SVOYAK_MAX_CONNECTIONS;
});

describe('ConnectionCount', () => {
  it('refuses an address past its own limit while others still get in', () => {
    process.env.SVOYAK_CONNECTIONS_PER_ADDRESS = '2';
    const count = new ConnectionCount();

    const admitted = ['a', 'a', 'a', 'b'].map((address) => count.admit(address));

    expect(admitted).toEqual([true, true, false, true]);
  });

  it('refuses everyone once the server holds its total', () => {
    process.env.SVOYAK_MAX_CONNECTIONS = '2';
    const count = new ConnectionCount();

    const admitted = ['a', 'b', 'c'].map((address) => count.admit(address));

    expect(admitted).toEqual([true, true, false]);
  });

  it('lets a connection in again once one from the same address closes', () => {
    process.env.SVOYAK_CONNECTIONS_PER_ADDRESS = '1';
    const count = new ConnectionCount();
    count.admit('a');

    count.release('a');

    expect(count.admit('a')).toBe(true);
  });
});
