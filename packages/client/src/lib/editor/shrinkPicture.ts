/** The longest side a picture keeps after normalizing (D-112): sharp on any TV. */
export const MAX_PICTURE_SIDE = 2560;

/** The type a picture is written back in: its own, PNG for transparency, JPEG for the rest. */
function typeFor(path: string): string {
  const extension = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  if (extension === 'png') return 'image/png';
  if (extension === 'webp') return 'image/webp';
  return 'image/jpeg';
}

/** An oversized picture scaled to `MAX_PICTURE_SIDE` and written again in its own format
 *  (JPEG at 0.85), in the browser (D-122). Null when that isn't smaller. */
export async function shrinkPicture(file: Blob, path: string): Promise<Blob | null> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_PICTURE_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(bitmap.width * scale)),
    Math.max(1, Math.round(bitmap.height * scale)),
  );
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const shrunk = await canvas.convertToBlob({ type: typeFor(path), quality: 0.85 });
  return shrunk.size < file.size ? shrunk : null;
}
