/** Profile pictures live in this browser's storage, so they are cropped to a square and
 *  shrunk here rather than kept at phone-camera size. */
export const PICTURE_SIZE = 256;
const QUALITY = 0.85;

export async function pictureFromFile(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = PICTURE_SIZE;
    canvas.height = PICTURE_SIZE;

    const context = canvas.getContext('2d');
    if (!context) throw new Error('no 2d context');
    context.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      PICTURE_SIZE,
      PICTURE_SIZE,
    );
    return canvas.toDataURL('image/jpeg', QUALITY);
  } finally {
    bitmap.close();
  }
}
