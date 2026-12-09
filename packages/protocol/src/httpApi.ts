import type { ImportReport, PackSummary } from '@svoyak/siq';
import { z } from 'zod';

/** The WebSocket endpoint path, shared so client and server can't drift. */
export const SOCKET_PATH = '/ws';

export const HEALTH_PATH = '/api/health';

export const HealthResponse = z.object({
  ok: z.literal(true),
  serverTime: z.number(),
});
export type HealthResponse = z.infer<typeof HealthResponse>;

export const PACKS_PATH = '/api/packs';

/** The host uploads the file as the request body and names it in this header, so nothing
 *  has to parse multipart just to move one file. */
export const PACK_NAME_HEADER = 'x-pack-name';
/** Opens a pack's questions and answers (`GET /api/packs/<id>`): given to the browser that
 *  uploaded it, and only to it — the table gets a round's files, never the pack. */
export const PACK_KEY_HEADER = 'x-pack-key';

/** The server's own answer, so it is typed rather than re-validated: schemas guard what
 *  clients send, not what we send them. */
export interface PackUploadResult {
  packId: string;
  fileName: string;
  bytes: number;
  summary: PackSummary;
  report: ImportReport;
  /** What opens this pack's questions and answers, sent as `PACK_KEY_HEADER`. */
  packKey: string;
  /** Set when the server already had this pack: the same bytes, or the same questions in
   *  a different file (D-47). */
  knownAs?: { how: 'file' | 'questions'; fileName: string; packId: string; storedAt: number };
}

export interface ApiError {
  error: string;
}
