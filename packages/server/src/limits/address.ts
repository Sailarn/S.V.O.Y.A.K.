import type { IncomingMessage } from 'node:http';

const FORWARDED_FOR = 'x-forwarded-for';

/** Who is asking, for counting what one address does (D-163). Behind a proxy every request
 *  comes from the proxy, so with `SVOYAK_TRUST_PROXY=1` the address is the last one the
 *  proxy added to `X-Forwarded-For` — the last, because anything before it the browser
 *  could have written itself. */
export function clientAddress(req: IncomingMessage): string {
  const direct = req.socket.remoteAddress ?? 'unknown';
  if (process.env.SVOYAK_TRUST_PROXY !== '1') return direct;

  const header = req.headers[FORWARDED_FOR];
  const chain = Array.isArray(header) ? header.join(',') : (header ?? '');
  const last = chain.split(',').at(-1)?.trim();
  return last ? last : direct;
}
