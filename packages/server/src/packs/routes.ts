import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  PACK_KEY_HEADER,
  PACK_NAME_HEADER,
  PACKS_PATH,
  type PackUploadResult,
} from '@svoyak/protocol';
import { PackParseError } from '@svoyak/siq';
import { clientAddress } from '../limits/address.ts';
import { refusePackUpload } from '../limits/gates.ts';
import { count } from '../metrics/days.ts';
import { fail, refuse, sendJson } from '../reply.ts';
import { importPack, PackTooLargeError } from './import.ts';
import { opensPack, packKeyOf } from './packKey.ts';
import { PackNotFound, readPack, serveMedia } from './serve.ts';

/** The name a pack goes by when its upload names none. */
const UNNAMED_PACK = 'pack.siq';
const CANT_READ = 'The pack could not be read.';
/** `/api/packs/<id>` and `/api/packs/<id>/media/<entry inside the pack>`. */
const PACK_ROUTE = new RegExp(`^${PACKS_PATH}/([0-9a-f]{64})(?:/media/(.+))?$`);

function fileNameOf(req: IncomingMessage): string {
  const header = req.headers[PACK_NAME_HEADER];
  const raw = Array.isArray(header) ? header[0] : header;
  if (!raw) return UNNAMED_PACK;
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
  const refusal = refusePackUpload(clientAddress(req));
  if (refusal) {
    refuse(req, res, refusal);
    return;
  }
  try {
    const imported = await importPack(fileNameOf(req), req);
    count('packsUploaded');
    const body: PackUploadResult = { ...imported, packKey: packKeyOf(imported.packId) };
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
    fail(res, 400, error instanceof Error ? error.message : CANT_READ);
  }
}

/** A pack's questions — for its uploader alone — or one of its files. */
async function getPack(
  route: { packId: string; entry: string | undefined },
  req: IncomingMessage,
  res: ServerResponse,
) {
  try {
    if (route.entry === undefined) {
      // The questions and answers open only for the browser that uploaded the pack.
      if (!opensPack(route.packId, req.headers[PACK_KEY_HEADER])) {
        fail(res, 403, 'Only the host who uploaded this pack can open it.');
        return;
      }
      sendJson(res, 200, await readPack(route.packId));
      return;
    }
    await serveMedia(route.packId, route.entry, req.headers.range, res);
  } catch (error) {
    if (error instanceof PackNotFound) {
      fail(res, 404, 'That pack is no longer on the server.');
      return;
    }
    fail(res, 500, error instanceof Error ? error.message : CANT_READ);
  }
}

/** The packs' part of the API. True when the request was its. */
export function packsRoute(req: IncomingMessage, res: ServerResponse, url: URL): boolean {
  if (req.method === 'POST' && url.pathname === PACKS_PATH) {
    void uploadPack(req, res);
    return true;
  }
  // Matched on the address as sent, its entry's own encoding untouched.
  const sent = req.url?.split('?')[0] ?? '';
  const match = req.method === 'GET' ? PACK_ROUTE.exec(sent) : null;
  if (!match) return false;
  const [, packId = '', entry] = match;
  void getPack({ packId, entry }, req, res);
  return true;
}
