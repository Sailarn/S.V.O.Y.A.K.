/** What the server's answers say about themselves: their type, and how long a browser may
 *  keep them. */
export const ContentType = {
  json: 'application/json; charset=utf-8',
  binary: 'application/octet-stream',
  csv: 'text/csv; charset=utf-8',
  jsonLines: 'application/x-ndjson; charset=utf-8',
} as const;

/** Never kept: an answer that is about this moment. */
export const NO_STORE = { 'cache-control': 'no-store' } as const;

/** Kept for a year: a file whose address changes whenever its bytes do. */
export const KEEP_FOREVER = 'public, max-age=31536000, immutable';
