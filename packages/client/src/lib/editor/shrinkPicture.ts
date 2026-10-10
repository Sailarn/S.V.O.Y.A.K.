import { SIZE_LIMITS } from '@svoyak/siq';
import type { ShrunkPicture } from '@/lib/editor/normalize';

/** The longest side a picture keeps after normalizing (D-112): sharp on any TV. */
export const MAX_PICTURE_SIDE = 2560;

/** The longest sides tried, largest first, until the picture fits SIGame's limit. */
const SMALLER_SIDES = [1920, 1600, 1280];

const JPEG_QUALITY = 0.85;

/** What a picture is written back as. */
interface PictureFormat {
  type: string;
  extension: string;
}

/** A see-through PNG stays a PNG; an opaque one becomes a JPEG, which is what makes a photo
 *  saved as PNG smaller at all. A JPEG or a WebP keeps its own format and extension. */
export function pictureFormat(path: string, seeThrough: boolean): PictureFormat {
  const extension = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  if (extension === 'png' && seeThrough) return { type: 'image/png', extension: 'png' };
  if (extension === 'webp') return { type: 'image/webp', extension: 'webp' };
  return { type: 'image/jpeg', extension: extension === 'jpeg' ? 'jpeg' : 'jpg' };
}

/** The picture's own longest side (at most the cap), then each smaller step below it. */
export function sidesToTry(longest: number): number[] {
  const first = Math.min(longest, MAX_PICTURE_SIDE);
  return [first, ...SMALLER_SIDES.filter((side) => side < first)];
}

function drawn(bitmap: ImageBitmap, side: number): OffscreenCanvas {
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(bitmap.width * scale)),
    Math.max(1, Math.round(bitmap.height * scale)),
  );
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function hasSeeThrough(canvas: OffscreenCanvas): boolean {
  const pixels = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;
  if (!pixels) return false;
  for (let alpha = 3; alpha < pixels.length; alpha += 4) {
    if ((pixels[alpha] ?? 255) < 255) return true;
  }
  return false;
}

/** An oversized picture made smaller in the browser (D-122): written in its format (an opaque
 *  PNG as a JPEG), scaled down step by step until it fits SIGame's limit. Null when that isn't
 *  smaller than it was. */
export async function shrinkPicture(file: Blob, path: string): Promise<ShrunkPicture | null> {
  const bitmap = await createImageBitmap(file);
  try {
    let format: PictureFormat | null = null;
    let picture: Blob | null = null;
    for (const side of sidesToTry(Math.max(bitmap.width, bitmap.height))) {
      const canvas = drawn(bitmap, side);
      format ??= pictureFormat(path, hasSeeThrough(canvas));
      picture = await canvas.convertToBlob({ type: format.type, quality: JPEG_QUALITY });
      if (picture.size <= SIZE_LIMITS.image) break;
    }
    if (!picture || !format || picture.size >= file.size) return null;
    return { picture, extension: format.extension };
  } finally {
    bitmap.close();
  }
}
