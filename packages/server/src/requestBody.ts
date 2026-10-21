import type { IncomingMessage } from 'node:http';

/** The most a JSON request may weigh: a room's settings, a sound map — never more than a few
 *  kilobytes, so anything bigger is somebody filling the server's memory. */
export const JSON_BODY_LIMIT = 64 * 1024;

/** What a request sent, up to `limit` bytes; a bigger one is refused as soon as it passes the
 *  limit, before the rest is held. */
export async function bodyOf(req: IncomingMessage, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buffer = chunk as Buffer;
    total += buffer.byteLength;
    if (total > limit) throw new RangeError('The request is too large.');
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}

/** What a request sent as JSON, up to the JSON limit; throws for too much or for what isn't
 *  JSON. */
export async function jsonBodyOf(req: IncomingMessage): Promise<unknown> {
  return JSON.parse((await bodyOf(req, JSON_BODY_LIMIT)).toString('utf8'));
}
