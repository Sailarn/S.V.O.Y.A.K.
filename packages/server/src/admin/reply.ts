import type { IncomingMessage, ServerResponse } from 'node:http';
import { ContentType, NO_STORE } from '../httpHeaders.ts';

/** How the admin's server side reads requests and answers them (D-165). */

const COOKIE = 'svoyak_admin';
/** An admin request's body is a few fields; anything bigger is not one. */
const MAX_BODY_BYTES = 4096;

export const HttpStatus = {
  ok: 200,
  noContent: 204,
  badRequest: 400,
  unauthorized: 401,
  notFound: 404,
  tooMany: 429,
  failed: 500,
} as const;

export function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { ...NO_STORE, 'content-type': ContentType.json });
  res.end(JSON.stringify(body));
}

/** A CSV file to save, named `name`. */
export function csv(res: ServerResponse, name: string, body: string): void {
  res.writeHead(HttpStatus.ok, {
    ...NO_STORE,
    'content-type': ContentType.csv,
    'content-disposition': `attachment; filename="${name}"`,
  });
  res.end(body);
}

/** A game's log as its lines of JSON (D-207): to read in the admin, or — `download` — to
 *  save as a file named `name`. */
export function jsonLines(
  res: ServerResponse,
  file: { name: string; body: string; download: boolean },
): void {
  res.writeHead(HttpStatus.ok, {
    ...NO_STORE,
    'content-type': ContentType.jsonLines,
    ...(file.download ? { 'content-disposition': `attachment; filename="${file.name}"` } : {}),
  });
  res.end(file.body);
}

/** An answer with nothing in it, setting the session cookie on the way. */
export function noContent(res: ServerResponse, cookie: string): void {
  res.writeHead(HttpStatus.noContent, { ...NO_STORE, 'set-cookie': cookie });
  res.end();
}

export function sessionOf(req: IncomingMessage): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === COOKIE) return value.join('=');
  }
  return undefined;
}

/** The session cookie: never readable by the page, never sent from another site, and only
 *  over HTTPS on a server that has it. */
export function sessionCookie(token: string, maxAgeSeconds: number): string {
  const secure = process.env.SVOYAK_PUBLIC_URL?.startsWith('https:') ? '; Secure' : '';
  return `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeSeconds}${secure}`;
}

export async function readJson(req: IncomingMessage): Promise<Record<string, unknown> | null> {
  // A form from another site can't send JSON: one more wall besides the cookie's own.
  if (!req.headers['content-type']?.startsWith('application/json')) return null;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(chunk as Buffer);
  }
  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}
