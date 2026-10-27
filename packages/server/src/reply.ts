import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ApiError } from '@svoyak/protocol';
import type { Refusal } from './limits/gates.ts';

export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

/** The API's error: its status, and a line that says what went wrong. */
export function fail(res: ServerResponse, status: number, message: string): void {
  // A stream that failed halfway has already sent its headers. Reporting the error would
  // throw, and an unhandled throw here would take the whole server down with it.
  if (res.headersSent) {
    res.destroy();
    return;
  }
  const body: ApiError = { error: message };
  sendJson(res, status, body);
}

/** Answers a refused request (D-163). Whatever the browser was still sending is drained
 *  rather than read, so it does not land on the disk. */
export function refuse(req: IncomingMessage, res: ServerResponse, refusal: Refusal): void {
  req.resume();
  fail(res, refusal.status, refusal.message);
}
