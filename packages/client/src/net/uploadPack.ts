import {
  type ApiError,
  PACK_NAME_HEADER,
  PACKS_PATH,
  type PackUploadResult,
} from '@svoyak/protocol';
import { CONTENT_TYPE_HEADER, ContentType } from '@/net/http';
import { isServerBusy, ServerBusy } from '@/net/serverBusy';

export class UploadFailed extends Error {}

/** XHR rather than fetch: a 150 MB pack on a phone needs a progress bar, and fetch still
 *  cannot report upload progress. */
export function uploadPack(
  file: File,
  onProgress: (fraction: number) => void,
): { done: Promise<PackUploadResult>; cancel: () => void } {
  const request = new XMLHttpRequest();

  const done = new Promise<PackUploadResult>((resolve, reject) => {
    request.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    });

    request.addEventListener('load', () => {
      if (request.status === 201) {
        resolve(JSON.parse(request.responseText) as PackUploadResult);
        return;
      }
      reject(
        isServerBusy(request.status) ? new ServerBusy() : new UploadFailed(errorFrom(request)),
      );
    });

    request.addEventListener('error', () => reject(new UploadFailed('')));
    request.addEventListener('abort', () => reject(new UploadFailed('')));

    request.open('POST', PACKS_PATH);
    request.setRequestHeader(CONTENT_TYPE_HEADER, ContentType.binary);
    // The name travels in a header, so it survives any characters a file name may hold.
    request.setRequestHeader(PACK_NAME_HEADER, encodeURIComponent(file.name));
    request.send(file);
  });

  return { done, cancel: () => request.abort() };
}

function errorFrom(request: XMLHttpRequest): string {
  try {
    return (JSON.parse(request.responseText) as ApiError).error;
  } catch {
    return '';
  }
}
