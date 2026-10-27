import { describe, expect, it } from 'vitest';
import { receivedBytesOf, sentBytesOf } from './network.ts';

const TABLE = `Inter-|   Receive                                                |  Transmit
 face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed
    lo:  500000    100    0    0    0     0          0         0   500000    100    0    0    0     0       0          0
  eth0: 9000000   7000    0    0    0     0          0         0  4200000   3000    0    0    0     0       0          0
docker0:      0      0    0    0    0     0          0         0      800      9    0    0    0     0       0          0
`;

describe('sentBytesOf', () => {
  it('adds what every card but the loopback sent', () => {
    expect(sentBytesOf(TABLE)).toBe(4_200_800);
  });

  it('is nothing for a table with no cards', () => {
    expect(sentBytesOf('')).toBe(0);
  });
});

describe('receivedBytesOf', () => {
  it('adds what every card but the loopback took in', () => {
    expect(receivedBytesOf(TABLE)).toBe(9_000_000);
  });
});
