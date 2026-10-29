import type { Pixels } from '@svoyak/siq/document';

/** How long a video is given to say its size before it counts as unknown. */
const METADATA_TIMEOUT_MS = 10_000;

async function picturePixels(file: Blob): Promise<Pixels | null> {
  try {
    const bitmap = await createImageBitmap(file);
    try {
      return { width: bitmap.width, height: bitmap.height };
    } finally {
      bitmap.close();
    }
  } catch {
    return null;
  }
}

function videoPixels(file: Blob): Promise<Pixels | null> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'metadata';
  video.muted = true;
  return new Promise<Pixels | null>((resolve) => {
    const timer = setTimeout(() => resolve(null), METADATA_TIMEOUT_MS);
    video.onloadedmetadata = () => {
      clearTimeout(timer);
      resolve(video.videoWidth > 0 ? { width: video.videoWidth, height: video.videoHeight } : null);
    };
    video.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    video.src = url;
  }).finally(() => {
    video.removeAttribute('src');
    URL.revokeObjectURL(url);
  });
}

/** A picture's or a video's width and height, read in the browser — nothing goes to the server
 *  (D-188); null when the browser can't read it. */
export function pixelsOf(file: Blob, kind: 'image' | 'video'): Promise<Pixels | null> {
  return kind === 'image' ? picturePixels(file) : videoPixels(file);
}
