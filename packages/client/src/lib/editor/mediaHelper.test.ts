import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { whenFree } from '@/lib/editor/mediaHelper';

const BUSY = () => new Response(null, { status: 503, headers: { 'retry-after': '3' } });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('whenFree', () => {
  it('asks again after the time the busy helper names, until it answers', async () => {
    const request = vi
      .fn<() => Promise<Response>>()
      .mockResolvedValueOnce(BUSY())
      .mockResolvedValueOnce(new Response('done'));

    const answer = whenFree(request);
    await vi.advanceTimersByTimeAsync(3000);

    expect(await (await answer).text()).toBe('done');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('takes a 503 that names no wait as the answer', async () => {
    const response = await whenFree(async () => new Response(null, { status: 503 }));

    expect(response.status).toBe(503);
  });

  it('stops waiting the moment the work is called off', async () => {
    const controller = new AbortController();
    const answer = whenFree(async () => BUSY(), controller.signal);
    const settled = expect(answer).rejects.toThrow();

    controller.abort(new Error('called off'));

    await settled;
  });
});
