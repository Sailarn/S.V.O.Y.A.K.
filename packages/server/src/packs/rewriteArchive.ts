import { once } from 'node:events';
import { createWriteStream } from 'node:fs';
import yauzl from 'yauzl-promise';
import { ZipFile } from 'yazl';
import type { FetchedFile } from './fetchExternal.ts';

const CONTENT_XML = 'content.xml';

/** Writes the second pack (D-46): every entry of the original, plus the files we
 *  downloaded, with a `content.xml` whose links now point at them. The result is a real
 *  `.siq` — nothing downstream, including SIGame itself, needs to know it was rewritten. */
export async function rewriteArchive(
  originalPath: string,
  outputPath: string,
  contentXml: string,
  fetched: readonly FetchedFile[],
): Promise<void> {
  const source = await yauzl.open(originalPath);
  const zip = new ZipFile();
  const output = createWriteStream(outputPath);
  const finished = once(output, 'close');
  zip.outputStream.pipe(output);

  try {
    for await (const entry of source) {
      if (entry.filename.endsWith('/')) continue;
      if (entry.filename.toLowerCase() === CONTENT_XML) continue;
      zip.addReadStream(await entry.openReadStream(), entry.filename);
    }

    zip.addBuffer(Buffer.from(contentXml, 'utf8'), CONTENT_XML);
    for (const file of fetched) zip.addBuffer(file.bytes, file.entry);

    zip.end();
    await finished;
  } finally {
    await source.close();
  }
}
