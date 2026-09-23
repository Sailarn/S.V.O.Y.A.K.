/** Profile pictures live in this browser's storage, so they are cut to the square the person
 *  chose and shrunk here rather than kept at phone-camera size. */
export const PICTURE_SIZE = 256;
const QUALITY = 0.85;

export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The chosen square, kept inside the photo: a cropper can hand back an area a pixel or two
 *  past an edge, or larger than the photo itself, and drawing from outside it leaves a
 *  black band. */
export function cropInside(area: Area, photo: { width: number; height: number }): Area {
  const side = Math.min(area.width, area.height, photo.width, photo.height);
  const x = Math.min(Math.max(area.x, 0), photo.width - side);
  const y = Math.min(Math.max(area.y, 0), photo.height - side);
  return { x, y, width: side, height: side };
}

/** The square a person chose on their photo (in the photo's own pixels), as a small JPEG. */
export async function pictureFromArea(source: Blob, area: Area): Promise<string> {
  const bitmap = await createImageBitmap(source);
  try {
    const crop = cropInside(area, bitmap);
    const canvas = document.createElement('canvas');
    canvas.width = PICTURE_SIZE;
    canvas.height = PICTURE_SIZE;

    const context = canvas.getContext('2d');
    if (!context) throw new Error('no 2d context');
    context.drawImage(
      bitmap,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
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
