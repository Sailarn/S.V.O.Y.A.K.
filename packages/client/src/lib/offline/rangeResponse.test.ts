import { describe, expect, it } from 'vitest';
import { byteRange, rangeResponse } from '@/lib/offline/rangeResponse';

const file = () =>
  new Response(new Blob(['0123456789']), { headers: { 'content-type': 'video/mp4' } });

describe('byteRange', () => {
  it('reads an open range, a closed one, and one from the end', () => {
    expect(byteRange('bytes=0-', 10)).toEqual({ start: 0, end: 9 });
    expect(byteRange('bytes=2-4', 10)).toEqual({ start: 2, end: 4 });
    expect(byteRange('bytes=-3', 10)).toEqual({ start: 7, end: 9 });
  });

  it('cuts a range past the end down to the file', () => {
    expect(byteRange('bytes=8-100', 10)).toEqual({ start: 8, end: 9 });
  });

  it('refuses what it cannot serve', () => {
    expect(byteRange('bytes=10-', 10)).toBeNull();
    expect(byteRange('bytes=0-1,3-4', 10)).toBeNull();
    expect(byteRange('bytes=-', 10)).toBeNull();
  });
});

describe('rangeResponse', () => {
  it('answers a range with exactly its bytes, as a 206', async () => {
    const response = await rangeResponse(file(), 'bytes=2-4');

    expect(response.status).toBe(206);
    expect(response.headers.get('content-range')).toBe('bytes 2-4/10');
    expect(response.headers.get('content-type')).toBe('video/mp4');
    expect(await response.text()).toBe('234');
  });

  it('answers no range with the whole file', async () => {
    const response = await rangeResponse(file(), null);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('0123456789');
  });

  it('says 416 for a range outside the file', async () => {
    const response = await rangeResponse(file(), 'bytes=20-30');

    expect(response.status).toBe(416);
    expect(response.headers.get('content-range')).toBe('bytes */10');
  });
});
