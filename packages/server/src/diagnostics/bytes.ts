/** How many bytes a piece of data takes as sent: a string as UTF-8, a buffer as itself, a
 *  socket message's fragments added up. Anything else counts as nothing. */
export function byteSize(data: unknown): number {
  if (typeof data === 'string') return Buffer.byteLength(data);
  if (data instanceof Uint8Array || data instanceof ArrayBuffer) return data.byteLength;
  if (Array.isArray(data)) return data.reduce((total: number, part) => total + byteSize(part), 0);
  return 0;
}
