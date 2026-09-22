import { describe, expect, it } from 'vitest';
import { syncSample } from './connection.ts';

describe('syncSample', () => {
  it('reads zero offset and zero RTT for an instant, perfectly synced round trip', () => {
    expect(syncSample(1_000, 1_000, 1_000)).toEqual({ offset: 0, rtt: 0 });
  });

  it('estimates the offset as the server time minus the round trip midpoint', () => {
    // Sent at 1_000, the server answers at 1_100 of its own clock, received at 1_040 —
    // the midpoint of the trip is (1_000 + 1_040) / 2 = 1_020, so the server reads 80
    // ahead of this browser at that instant.
    expect(syncSample(1_000, 1_100, 1_040)).toEqual({ offset: 80, rtt: 40 });
  });

  it('reads a negative offset when the server clock trails the local one', () => {
    expect(syncSample(1_000, 900, 1_020)).toEqual({ offset: -110, rtt: 20 });
  });

  it('reports the round trip time as received minus sent, regardless of the offset', () => {
    expect(syncSample(5_000, 5_500, 5_250).rtt).toBe(250);
  });
});
