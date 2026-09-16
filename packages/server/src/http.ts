import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  type ApiError,
  HEALTH_PATH,
  type HealthResponse,
  PACK_NAME_HEADER,
  PACKS_PATH,
  type PackUploadResult,
} from '@svoyak/protocol';
import { PackParseError } from '@svoyak/siq';
import { importPack, PackTooLargeError } from './packs/import.ts';

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function fail(res: ServerResponse, status: number, message: string): void {
  const body: ApiError = { error: message };
  sendJson(res, status, body);
}

function fileNameOf(req: IncomingMessage): string {
  const header = req.headers[PACK_NAME_HEADER];
  const raw = Array.isArray(header) ? header[0] : header;
  if (!raw) return 'pack.siq';
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** The host sends the `.siq` as the request body; the server stores it and answers with
 *  what the pack contains and what is wrong with it. Nothing about a pack's contents is
 *  ever a reason to refuse it (D-29). */
async function uploadPack(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const imported = await importPack(fileNameOf(req), req);
    const body: PackUploadResult = imported;
    sendJson(res, 201, body);
  } catch (error) {
    if (error instanceof PackTooLargeError) {
      fail(res, 413, error.message);
      return;
    }
    if (error instanceof PackParseError) {
      fail(res, 415, error.message);
      return;
    }
    fail(res, 400, error instanceof Error ? error.message : 'The pack could not be read.');
  }
}

export function handleHttp(req: IncomingMessage, res: ServerResponse): void {
  if (req.method === 'GET' && req.url === HEALTH_PATH) {
    const body: HealthResponse = { ok: true, serverTime: Date.now() };
    sendJson(res, 200, body);
    return;
  }

  if (req.method === 'POST' && req.url === PACKS_PATH) {
    void uploadPack(req, res);
    return;
  }

  res.writeHead(404).end();
}
