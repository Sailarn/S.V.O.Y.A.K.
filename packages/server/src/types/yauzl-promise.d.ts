/** `yauzl-promise` ships no types; this is the slice of its API the importer uses. */
declare module 'yauzl-promise' {
  import type { Readable } from 'node:stream';

  export interface Entry {
    filename: string;
    uncompressedSize: number;
    openReadStream(): Promise<Readable>;
  }

  export abstract class Zip implements AsyncIterable<Entry> {
    close(): Promise<void>;
    [Symbol.asyncIterator](): AsyncIterator<Entry>;
  }

  export function open(path: string): Promise<Zip>;
  export type { Entry as ZipEntry };

  const yauzl: { open: typeof open };
  export default yauzl;
}
