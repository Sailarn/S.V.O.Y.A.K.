const RANGE = /^bytes=(\d*)-(\d*)$/;

/** The first byte and the last of a `Range: bytes=…` header against a file of `size` bytes —
 *  null for a range it cannot serve, or a header that asks for more than one. */
export function byteRange(header: string, size: number): { start: number; end: number } | null {
  const match = RANGE.exec(header.trim());
  if (!match) return null;
  const [, first = '', last = ''] = match;
  if (first === '' && last === '') return null;
  // `bytes=-500`: the last 500 bytes.
  const start = first === '' ? Math.max(0, size - Number(last)) : Number(first);
  const end = first === '' || last === '' ? size - 1 : Math.min(Number(last), size - 1);
  return start <= end && start < size ? { start, end } : null;
}

/** A kept file answered as the browser asked for it: whole, or the bytes of its `Range` —
 *  which is how a `<video>` reads, and the server's own 206 cannot be kept. */
export async function rangeResponse(kept: Response, rangeHeader: string | null): Promise<Response> {
  if (rangeHeader === null) return kept;
  const blob = await kept.blob();
  const type = kept.headers.get('content-type') ?? blob.type;
  const range = byteRange(rangeHeader, blob.size);
  if (!range) {
    return new Response(null, {
      status: 416,
      headers: { 'content-range': `bytes */${blob.size}` },
    });
  }
  const { start, end } = range;
  return new Response(blob.slice(start, end + 1, type), {
    status: 206,
    headers: {
      'content-type': type,
      'content-range': `bytes ${start}-${end}/${blob.size}`,
      'content-length': String(end - start + 1),
      'accept-ranges': 'bytes',
    },
  });
}
